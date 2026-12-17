import test from "node:test";
import assert from "node:assert/strict";
import { createSchemaInitializer } from "../schema.js";
function fixture(existing={users:"users",applications:"applications"}, fail=false){
  const calls=[];
  const db={connect:async()=>{calls.push("connect");return {query:async sql=>{calls.push(sql);if(sql.startsWith("SELECT to_regclass"))return {rows:[existing]};if(sql==="MIGRATION"&&fail)throw new Error("temporary error");return {};},release:()=>calls.push("release")};}};
  return {calls,db};
}
test("migration runs only once across simultaneous requests and subsequent requests",async()=>{
  const {calls,db}=fixture();const ensure=createSchemaInitializer(db,async()=>"MIGRATION");
  await Promise.all([ensure(),ensure(),ensure()]);await ensure();
  assert.equal(calls.filter(x=>x==="MIGRATION").length,1);assert.equal(calls.filter(x=>x==="release").length,1);
});
test("migration rejects a database without existing tables and retries after failures",async()=>{
  const {calls,db}=fixture({users:null,applications:null});const ensure=createSchemaInitializer(db,async()=>"MIGRATION");
  await assert.rejects(ensure(),/tables are missing/);await assert.rejects(ensure());
  assert.equal(calls.filter(x=>x==="connect").length,2);assert.ok(!calls.includes("MIGRATION"));assert.equal(calls.filter(x=>x==="ROLLBACK").length,2);
});
test("failed migration rolls back and releases the database connection",async()=>{
  const {calls,db}=fixture(undefined,true);const ensure=createSchemaInitializer(db,async()=>"MIGRATION");
  await assert.rejects(ensure(),/temporary error/);assert.deepEqual(calls.slice(-2),["ROLLBACK","release"]);
});
