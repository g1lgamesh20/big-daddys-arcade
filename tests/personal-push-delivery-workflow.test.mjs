import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const file=readFileSync(new URL("../.github/workflows/personal-push-production-delivery.yml",import.meta.url),"utf8");
test("delivery schedule requires all three independent repository approvals",()=>{
  assert.match(file,/vars\.PERSONAL_PUSH_SEND_ENABLED == 'true'/);
  assert.match(file,/vars\.PERSONAL_PUSH_PRODUCTION_SEND_APPROVED == 'true'/);
  assert.match(file,/vars\.PERSONAL_PUSH_ACHIEVEMENT_DELIVERY_APPROVED == 'true'/);
  assert.match(file,/github\.ref == 'refs\/heads\/main'/);
  assert.match(file,/secrets\.PERSONAL_PUSH_WORKER_SECRET/);
  assert.doesNotMatch(file,/ONESIGNAL_REST_API_KEY/);
});
test("worker invocation uses single shell continuation backslashes",()=>{
  assert.doesNotMatch(file,/\\\\\n/);
  assert.match(file,/curl --fail-with-body[^\n]*\\\n\s+--request POST/);
  assert.match(file,/--header "x-worker-secret: \$WORKER_SECRET"/);
});
