"""The CDK app: `cdk synth` writes the CloudFormation template, `cdk deploy` applies it."""

import aws_cdk as cdk

from check_api.stack import CheckApiStack

app = cdk.App()
CheckApiStack(app, "DomainHealthCheck")
app.synth()
