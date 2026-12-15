"""The stack as CloudFormation: what is deployed, and the limits on it."""

import aws_cdk as cdk
import pytest
from aws_cdk.assertions import Match, Template

from check_api.stack import REGION, CheckApiStack


@pytest.fixture(scope="module")
def template() -> Template:
    # No bundling: these tests read the template, not the Lambda's code.
    app = cdk.App(context={"aws:cdk:bundling-stacks": []})
    stack = CheckApiStack(app, "Test")
    assert stack.region == REGION == "eu-north-1"
    return Template.from_stack(stack)


def test_one_lambda_on_arm64_with_a_ten_second_limit(template: Template) -> None:
    template.resource_count_is("AWS::Lambda::Function", 1)
    template.has_resource_properties(
        "AWS::Lambda::Function",
        {
            "Runtime": "python3.14",
            "Architectures": ["arm64"],
            "Handler": "domain_health.aws_lambda.handler",
            "Timeout": 10,
        },
    )


def test_its_logs_are_kept_for_seven_days_and_go_when_the_stack_goes(template: Template) -> None:
    template.resource_count_is("AWS::Logs::LogGroup", 1)
    template.has_resource(
        "AWS::Logs::LogGroup",
        {"Properties": {"RetentionInDays": 7}, "DeletionPolicy": "Delete"},
    )
    template.has_resource_properties(
        "AWS::Lambda::Function", {"LoggingConfig": {"LogGroup": Match.any_value()}}
    )


def test_the_only_route_is_get_check_and_it_needs_a_domain(template: Template) -> None:
    template.resource_count_is("AWS::ApiGateway::RestApi", 1)
    template.resource_count_is("AWS::ApiGateway::Resource", 1)
    template.has_resource_properties("AWS::ApiGateway::Resource", {"PathPart": "check"})
    template.resource_count_is("AWS::ApiGateway::Method", 1)
    template.has_resource_properties(
        "AWS::ApiGateway::Method",
        {
            "HttpMethod": "GET",
            "RequestParameters": {"method.request.querystring.domain": True},
            "RequestValidatorId": Match.any_value(),
            "Integration": {"Type": "AWS_PROXY"},
        },
    )
    template.has_resource_properties(
        "AWS::ApiGateway::RequestValidator", {"ValidateRequestParameters": True}
    )


def test_every_route_is_throttled_to_five_a_second_with_a_burst_of_ten(
    template: Template,
) -> None:
    template.has_resource_properties(
        "AWS::ApiGateway::Stage",
        {
            "MethodSettings": [
                {
                    "ResourcePath": "/*",
                    "HttpMethod": "*",
                    "ThrottlingRateLimit": 5,
                    "ThrottlingBurstLimit": 10,
                }
            ]
        },
    )


def test_nothing_that_holds_a_key_or_bills_while_idle_is_made(template: Template) -> None:
    kinds = {resource["Type"] for resource in template.to_json()["Resources"].values()}

    assert kinds == {
        "AWS::Lambda::Function",
        "AWS::Lambda::Permission",
        "AWS::IAM::Role",
        "AWS::Logs::LogGroup",
        "AWS::ApiGateway::RestApi",
        "AWS::ApiGateway::Resource",
        "AWS::ApiGateway::Method",
        "AWS::ApiGateway::RequestValidator",
        "AWS::ApiGateway::Deployment",
        "AWS::ApiGateway::Stage",
    }


def test_the_url_to_call_is_an_output(template: Template) -> None:
    template.has_output("CheckUrl", {})
