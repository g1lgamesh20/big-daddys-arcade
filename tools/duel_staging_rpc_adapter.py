"""Restricted staging RPC adapter contract, with no built-in network transport.

The caller injects a service-only RPC callable: rpc(function_name, params)->value.
This module deliberately cannot connect to Supabase or OneSignal by itself.
Only use against arcade_duel_test, NEVER production.
"""


class StagingDuelRpcAdapter:
    def __init__(self, rpc):
        if not callable(rpc):
            raise TypeError("rpc must be a callable")
        self._rpc = rpc

    def _call(self, name, **params):
        return self._rpc(name, params)

    @staticmethod
    def _single(value):
        if value is None or value == []:
            return None
        if isinstance(value, list):
            if len(value) != 1:
                raise ValueError("RPC returned multiple rows")
            value = value[0]
        if not isinstance(value, dict):
            raise ValueError("expected RPC row")
        return value

    def fetch_unfrozen_result(self):
        return self._single(self._call("peek_unfrozen_verified_duel_result"))

    def freeze(self, event_key, title, body):
        return self._bool(self._call("freeze_result_outbox",
                                     p_event_key=event_key, p_title=title,
                                     p_body=body))

    def claim(self, event_key, token):
        return self._single(self._call("claim_result_outbox_for_event",
                                       p_event_key=event_key,
                                       p_worker_token=token, p_lease_seconds=120))

    def read_claimed(self, event_key, token):
        return self._single(self._call("read_claimed_result_outbox",
                                       p_event_key=event_key,
                                       p_worker_token=token))

    def ack(self, event_key, token, provider_id):
        return self._bool(self._call("ack_result_outbox", p_event_key=event_key,
                                     p_worker_token=token, p_provider_id=provider_id))

    def fail(self, event_key, token, reason):
        return self._bool(self._call("fail_result_outbox", p_event_key=event_key,
                                     p_worker_token=token, p_error=reason))

    def hold(self, event_key, token, reason):
        return self._bool(self._call("hold_result_outbox", p_event_key=event_key,
                                     p_worker_token=token, p_reason=reason))

    @staticmethod
    def _bool(value):
        if type(value) is not bool:
            raise ValueError("RPC must return a boolean")
        return value
