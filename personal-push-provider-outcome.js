/* REVIEW ONLY. Classify OneSignal HTTP outcomes without automatic retries.
 * "uncertain" includes transport failures and ambiguous provider responses.
 * No provider calls, secrets, or database writes.
 */
export function classifyPersonalPushProviderOutcome({
 transportError=false,httpStatus=null,providerId=null,
 responseParsed=false
}={}){
 if(transportError===true)return {status:"failed",reason:"provider-outcome-uncertain",retry:false};
 if(!Number.isInteger(httpStatus)||httpStatus<100||httpStatus>599)
   return {status:"failed",reason:"provider-outcome-uncertain",retry:false};
 if(httpStatus>=200&&httpStatus<300){
   if(responseParsed===true&&typeof providerId==="string"&&
      /^[a-zA-Z0-9-]{8,128}$/.test(providerId))
     return {status:"sent",reason:"provider-accepted",retry:false};
   return {status:"failed",reason:"provider-outcome-uncertain",retry:false};
 }
 if(httpStatus===408||httpStatus===429||httpStatus>=500)
   return {status:"failed",reason:"provider-outcome-uncertain",retry:false};
 return {status:"failed",reason:"provider-rejected",retry:false};
}
