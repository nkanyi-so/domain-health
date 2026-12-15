"""The AWS Lambda behind `GET /check?domain=<name>`: the three checks over real DNS, as JSON.

The same path as `make check-domain`: the name is validated first, then SPF, DKIM and DMARC are
looked up under the per-domain lookup limit, then the rules give the fix list. No model, no key,
no stored data. `infra/` deploys it behind an API Gateway REST API, which sends the request as a
proxy event and limits how often it is called.
"""

import asyncio
import json
import logging
from collections.abc import Callable, Mapping
from typing import Any, TypedDict

from domain_health.check_domain import fixes_for
from domain_health.checks import CheckResults
from domain_health.checks.run import run_checks
from domain_health.domain_name import DomainRefusedError, public_domain
from domain_health.models import Fix, Frozen
from domain_health.resolver import CountingResolver, Resolver

log = logging.getLogger(__name__)

# What the name is refused as when the request gives none.
MISSING = "missing"


class CheckResponse(Frozen):
    domain: str
    checks: CheckResults
    # The checks that could not be made. Each says why in `checks`; none of them gives a fix.
    unavailable: list[str]
    fixes: list[Fix]
    queries: int


class ProxyResponse(TypedDict):
    statusCode: int
    headers: dict[str, str]
    body: str


Handler = Callable[[Mapping[str, Any], object], ProxyResponse]


def _response(status: int, body: str) -> ProxyResponse:
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json", "Cache-Control": "no-store"},
        "body": body,
    }


def _refused(reason: str, why: str) -> ProxyResponse:
    # The typed text is untrusted, so the log line says why it was refused and not what it was.
    print(json.dumps({"status": 400, "refused": reason}))
    return _response(400, json.dumps({"refused": reason, "why": why}))


async def _check(resolver: Resolver, domain: str) -> CheckResponse:
    counting = CountingResolver(resolver)
    results = await run_checks(counting, domain)
    return CheckResponse(
        domain=domain,
        checks=results,
        unavailable=results.unavailable,
        fixes=fixes_for(results),
        queries=counting.queries,
    )


def make_handler(resolver: Callable[[], Resolver]) -> Handler:
    """The handler over a way of building a resolver, which is called only for a valid name."""

    def handler(event: Mapping[str, Any], context: object) -> ProxyResponse:
        typed = (event.get("queryStringParameters") or {}).get("domain")
        if typed is None:
            return _refused(MISSING, "give a domain: /check?domain=example.com")
        try:
            domain = public_domain(typed)
        except DomainRefusedError as refused:
            return _refused(refused.reason.name.lower(), str(refused))
        try:
            found = asyncio.run(_check(resolver(), domain))
        except Exception:
            log.exception("the check of %s failed", domain)
            print(json.dumps({"domain": domain, "status": 500}))
            return _response(500, json.dumps({"error": "internal error"}))
        # Some checks made is an answer. None made is DNS not answering: the caller should retry.
        status = 503 if len(found.unavailable) == 3 else 200
        print(
            json.dumps(
                {
                    "domain": domain,
                    "status": status,
                    "queries": found.queries,
                    "unavailable": found.unavailable,
                }
            )
        )
        return _response(status, found.model_dump_json())

    return handler


def _live_resolver() -> Resolver:
    # Imported here so that only a valid name ever builds it. UDP: a Lambda outside a VPC can
    # send it, and the library asks again over TCP when an answer is cut short.
    from domain_health.resolver.live import LiveResolver

    return LiveResolver()


# What the Lambda runtime calls: `domain_health.aws_lambda.handler`.
handler = make_handler(_live_resolver)
