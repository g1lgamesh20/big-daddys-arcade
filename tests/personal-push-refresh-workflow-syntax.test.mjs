import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const workflow=readFileSync(new URL("../.github/workflows/update-legends.yml",import.meta.url),"utf8");
test("personal achievement preview steps are separate YAML lines",()=>{
  assert.doesNotMatch(workflow,/\\\\n\\s+(?:run:|if:|- name:)/);
  assert.match(workflow,/^      - name: Test read-only personal achievement delta preview/m);
  assert.match(workflow,/^        run: python -m unittest discover -s tools -p 'test_personal_push_achievement_preview.py'/m);
  assert.match(workflow,/^      - name: Preview prospective personal achievement notifications/m);
  assert.match(workflow,/^        run: python tools\/personal_push_achievement_preview.py/m);
});
