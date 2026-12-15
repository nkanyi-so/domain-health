"""The Lambda behind GET /check?domain=<name>: an API Gateway proxy event in, a JSON answer out."""

import json
import subprocess
import sys
from typing import Any

import pytest

from domain_health.aws_lambda import make_handler
from domain_health.resolver import Resolver, TxtAnswer, TxtStatus
from domain_health.resolver.fixture import FixtureResolver
from tests.dns_fixtures import dkim_record

D = "shop.example.org"
ZONE = {
    D: ["v=spf1 ip4:192.0.2.0/24 +all"],
    f"k1._domainkey.{D}": [dkim_record(2048)],
    f"_dmarc.{D}": ["v=DMARC1; p=reject"],
}


class Silent:
    """DNS that never answers."""

    async def txt(self, name: str) -> TxtAnswer:
        return TxtAnswer(status=TxtStatus.TIMEOUT)


def event(domain: str | None) -> dict[str, Any]:
    """The part of a REST API proxy event the handler reads. No query string at all is null."""
    return {
        "httpMethod": "GET",
        "path": "/check",
        "queryStringParameters": None if domain is None else {"domain": domain},
    }


def call(resolver: Resolver, domain: str | None) -> tuple[int, dict[str, Any]]:
    response = make_handler(lambda: resolver)(event(domain), None)
    assert response["headers"]["Content-Type"] == "application/json"
    body: dict[str, Any] = json.loads(response["body"])
    return response["statusCode"], body


def no_resolver() -> Resolver:
    raise AssertionError("a refused request must not build a resolver")


def test_a_valid_domain_gets_its_checks_and_fixes() -> None:
    # 1 lookup for SPF, 12 selectors, 1 for DMARC.
    status, body = call(FixtureResolver(ZONE), f"  {D.upper()}. ")

    assert status == 200
    assert body["domain"] == D
    assert body["checks"]["spf"]["check"]["all_qualifier"] == "+all"
    assert body["checks"]["dkim"]["check"]["keys"] == [{"selector": "k1", "key_bits": 2048}]
    assert body["checks"]["dmarc"]["check"]["policy"] == "reject"
    assert body["unavailable"] == []
    assert [fix["type"] for fix in body["fixes"]] == ["spf_plus_all"]
    assert body["queries"] == 14


@pytest.mark.parametrize(
    ("typed", "refused"),
    [
        ("192.0.2.1", "ip_address"),
        ("https://shop.example.org/", "scheme"),
        ("localhost", "reserved"),
        ("shop.internal", "internal"),
        ("not a domain", "not_a_name"),
        ("", "not_a_name"),
        ("a" * 300 + ".org", "too_long"),
    ],
)
def test_a_name_that_is_not_a_public_domain_is_refused_before_any_lookup(
    typed: str, refused: str
) -> None:
    response = make_handler(no_resolver)(event(typed), None)

    assert response["statusCode"] == 400
    body = json.loads(response["body"])
    assert body["refused"] == refused
    assert body["why"]


def test_a_request_with_no_domain_is_refused() -> None:
    for request in (event(None), {"queryStringParameters": {"other": "x"}}, {}):
        response = make_handler(no_resolver)(request, None)

        assert response["statusCode"] == 400
        assert json.loads(response["body"])["refused"] == "missing"


def test_dns_that_does_not_answer_is_a_503_and_never_a_missing_record() -> None:
    status, body = call(Silent(), D)

    assert status == 503
    assert body["unavailable"] == ["spf", "dkim", "dmarc"]
    assert "did not answer" in body["checks"]["spf"]["reason"]
    # Silence is not "no record": nothing is reported as a fault.
    assert body["fixes"] == []


def test_one_check_that_could_not_be_made_does_not_fail_the_request() -> None:
    status, body = call(FixtureResolver(ZONE, timeouts=[f"_dmarc.{D}"]), D)

    assert status == 200
    assert body["unavailable"] == ["dmarc"]
    assert body["checks"]["spf"]["check"]["present"] is True
    assert [fix["type"] for fix in body["fixes"]] == ["spf_plus_all"]


def test_an_unexpected_failure_is_a_500_that_says_nothing_about_the_cause() -> None:
    class Broken:
        async def txt(self, name: str) -> TxtAnswer:
            raise RuntimeError("resolver at 10.0.0.2 exploded")

    status, body = call(Broken(), D)

    assert status == 500
    assert body == {"error": "internal error"}


def test_one_line_is_logged_per_request_with_the_outcome(
    capsys: pytest.CaptureFixture[str],
) -> None:
    call(FixtureResolver(ZONE), D)
    make_handler(no_resolver)(event("\x1b[2Jevil\nname"), None)

    lines = [json.loads(line) for line in capsys.readouterr().out.splitlines()]

    assert lines[0] == {"domain": D, "status": 200, "queries": 14, "unavailable": []}
    # A refused name is untrusted text: it is not logged, only why it was refused.
    assert lines[1] == {"status": 400, "refused": "not_a_name"}


def test_the_handler_loads_nothing_the_bundle_does_not_carry() -> None:
    """The bundle is this package and the `lambda` dependency group, with no web framework and
    no Google client. An import of anything else would fail only once deployed."""
    carried = {"domain-health", "dnspython", "pydantic", "pydantic-core"}
    carried |= {"annotated-types", "typing-extensions", "typing-inspection"}
    # dnspython uses it when it is installed and does without it when it is not.
    optional = {"idna"}
    script = (
        "import sys\n"
        "from importlib.metadata import packages_distributions\n"
        "import domain_health.aws_lambda as entry\n"
        "entry._live_resolver()\n"
        "owners = packages_distributions()\n"
        "tops = {name.split('.')[0] for name in sys.modules}\n"
        "print(*sorted({owner.lower() for top in tops for owner in owners.get(top, [])}))\n"
    )

    done = subprocess.run(  # noqa: S603
        [sys.executable, "-c", script], capture_output=True, text=True, check=True
    )

    loaded = {name.replace("_", "-") for name in done.stdout.split()}
    assert {"dnspython", "pydantic"} <= loaded
    assert loaded - carried - optional == set()
