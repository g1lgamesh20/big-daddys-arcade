#!/usr/bin/env python3
"""NO-NETWORK review of OneSignal subscription identity response.

The provider response MUST be fetched by a trusted backend with server-held
credentials. Never accept response data, external_id, or authentication claims
from a browser. This validator alone is NOT ownership proof.
"""
import uuid


def validate_provider_identity(*, provider_response, subscription_id,
                               expected_external_id, authenticated_user_id,
                               verified_pass_user_id):
    """Require server-derived Player Pass identity and exact provider alias."""
    if not isinstance(provider_response, dict):
        return False
    if not all(isinstance(x, str) and x for x in (
        subscription_id, expected_external_id, authenticated_user_id,
        verified_pass_user_id,
    )):
        return False
    try:
        if str(uuid.UUID(subscription_id)) != subscription_id.lower():
            return False
        if str(uuid.UUID(authenticated_user_id)) != authenticated_user_id.lower():
            return False
    except (TypeError, ValueError, AttributeError):
        return False
    if authenticated_user_id != verified_pass_user_id:
        return False
    # Provider endpoint GET /apps/{app_id}/subscriptions/{id}/user/identity
    # is expected to return identity aliases. Fail closed if response shape
    # differs; confirm exact current API schema before deployment.
    identity = provider_response.get("identity")
    if not isinstance(identity, dict):
        return False
    external = identity.get("external_id")
    if not isinstance(external, str) or not external:
        return False
    return external == expected_external_id


if __name__ == "__main__":
    print("Provider identity response parser only; no network or approval.")
