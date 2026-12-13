/** Draft contract. Names are labels, not account identities or permission grants. */
export const OWNER_LIMIT=8;
/** @typedef {{kind:'person'|'agent',name:string}} Owner */
/** @param {Owner} owner */
export const typedOwnerKey=owner=>`${owner.kind}:${owner.name.trim().toLowerCase()}`;
/** @param {Owner[]|null|undefined} owners */
export const ownerSignature=owners=>JSON.stringify(owners?.length?owners:null);
/** @param {Owner[]} owners */
export function validateOwners(owners){
 if(owners.length>OWNER_LIMIT)return 'A record can have at most eight owners.';
 const seen=new Set();
 for(const o of owners){
  if(o.kind!=='person'&&o.kind!=='agent')return 'Choose Person or Agent.';
  if(!o.name.trim())return 'Enter an owner name.';
  if(o.name.length>60)return 'Use a name of 60 characters or fewer.';
  const key=typedOwnerKey(o);if(seen.has(key))return 'That name is already an owner of this type.';seen.add(key);
 }
 return '';
}
/** @param {Owner[]} draft @param {Owner['kind']} kind @param {string} input */
export function appendOwner(draft,kind,input){
 const name=input.trim().replace(/\s+/gu,' '),next=[...draft,{kind,name}],error=validateOwners(next);
 return {error,owners:error?draft:next};
}
/** @param {Owner[]} draft @param {number} index */
export const removeDraftOwner=(draft,index)=>draft.filter((_,i)=>i!==index);
/** @param {Owner[]} draft */
export const storedOwners=draft=>draft.length?draft.map(o=>({...o})):null;
