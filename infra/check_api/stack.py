"""One Lambda behind an API Gateway REST API: `GET /check?domain=<name>`.

Everything here bills per request and nothing bills while idle. The limits are the request's
only gate, since the route is public: API Gateway refuses a request with no `domain` and throttles
the rest, and the Lambda stops at ten seconds.
"""

import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

import jsii
from aws_cdk import (
    AssetHashType,
    BundlingOptions,
    CfnOutput,
    DockerImage,
    Duration,
    Environment,
    ILocalBundling,
    RemovalPolicy,
    Stack,
)
from aws_cdk import aws_apigateway as apigateway
from aws_cdk import aws_lambda as lambda_
from aws_cdk import aws_logs as logs
from constructs import Construct

# The project's one Region: its service control policy refuses every other.
REGION = "eu-north-1"
BACKEND = Path(__file__).resolve().parents[2] / "backend"

# The backend's code needs 3.14, so that is the runtime. The wheels are picked for it, not for
# the machine that builds the bundle.
PYTHON_VERSION = "3.14"
WHEEL_PLATFORM = "aarch64-manylinux_2_28"

TIMEOUT_SECONDS = 10
MEMORY_MB = 256
REQUESTS_PER_SECOND = 5
BURST = 10


def _uv() -> str:
    found = shutil.which("uv")
    if found is None:
        raise RuntimeError("uv is not on the PATH: it builds the Lambda's bundle")
    return found


@jsii.implements(ILocalBundling)
class UvBundle:
    """Builds the Lambda's bundle with uv, on this machine and with no Docker.

    The two libraries the checks need, at the versions in the backend's lockfile and with their
    hashes checked, as Linux arm64 wheels; then the backend's own package beside them.
    """

    def try_bundle(self, output_dir: str, *args: Any, **options: Any) -> bool:
        # The bundling options arrive as one positional value at run time and as keywords in the
        # library's types. None of them is read.
        uv = _uv()
        with tempfile.TemporaryDirectory() as temp:
            requirements = Path(temp) / "requirements.txt"
            subprocess.run(  # noqa: S603
                [
                    uv,
                    "export",
                    "--frozen",
                    "--only-group",
                    "lambda",
                    "--no-emit-project",
                    "--output-file",
                    str(requirements),
                ],
                cwd=BACKEND,
                check=True,
                capture_output=True,
            )
            subprocess.run(  # noqa: S603
                [
                    uv,
                    "pip",
                    "install",
                    "--requirements",
                    str(requirements),
                    "--require-hashes",
                    "--target",
                    output_dir,
                    "--python-version",
                    PYTHON_VERSION,
                    "--python-platform",
                    WHEEL_PLATFORM,
                    "--only-binary",
                    ":all:",
                    "--no-compile-bytecode",
                ],
                check=True,
                capture_output=True,
            )
        shutil.copytree(
            BACKEND / "src" / "domain_health",
            Path(output_dir) / "domain_health",
            ignore=shutil.ignore_patterns("__pycache__"),
        )
        return True


class CheckApiStack(Stack):
    def __init__(self, scope: Construct, construct_id: str) -> None:
        # The region is fixed here and the account is whichever one the credentials belong to.
        super().__init__(scope, construct_id, env=Environment(region=REGION))

        log_group = logs.LogGroup(
            self,
            "CheckLogs",
            retention=logs.RetentionDays.ONE_WEEK,
            removal_policy=RemovalPolicy.DESTROY,
        )

        check = lambda_.Function(
            self,
            "CheckFunction",
            description="SPF, DKIM and DMARC checks for one domain, over public DNS.",
            runtime=lambda_.Runtime.PYTHON_3_14,
            architecture=lambda_.Architecture.ARM_64,
            handler="domain_health.aws_lambda.handler",
            code=lambda_.Code.from_asset(
                str(BACKEND / "src"),
                # The hash is of the bundle, so the Lambda is replaced only when its code is.
                asset_hash_type=AssetHashType.OUTPUT,
                bundling=BundlingOptions(
                    # Never pulled: the local bundler always does the work.
                    image=DockerImage.from_registry("unused"),
                    local=UvBundle(),
                ),
            ),
            timeout=Duration.seconds(TIMEOUT_SECONDS),
            memory_size=MEMORY_MB,
            log_group=log_group,
        )

        api = apigateway.RestApi(
            self,
            "CheckApi",
            rest_api_name="domain-health-check",
            description="GET /check?domain=<name>",
            endpoint_types=[apigateway.EndpointType.REGIONAL],
            # No account-wide logging role: the stack changes nothing outside itself.
            cloud_watch_role=False,
            deploy_options=apigateway.StageOptions(
                stage_name="prod",
                throttling_rate_limit=REQUESTS_PER_SECOND,
                throttling_burst_limit=BURST,
            ),
        )
        api.root.add_resource("check").add_method(
            "GET",
            apigateway.LambdaIntegration(check),
            # A request with no `domain` is answered by API Gateway and never starts the Lambda.
            request_parameters={"method.request.querystring.domain": True},
            request_validator_options=apigateway.RequestValidatorOptions(
                validate_request_parameters=True
            ),
        )

        CfnOutput(self, "CheckUrl", value=api.url_for_path("/check"))
