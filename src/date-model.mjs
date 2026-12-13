// Common recorded/derived plan-date rules. No persistence or UI dependencies.
/** @typedef {{expectedDate?:string|null,due?:string|null,target?:string|null,targetDate?:string|null}} DateEntity */
/** @typedef {{date:string|null,from:'own'|'children'|null,count:number}} PlanDate */
/** @param {DateEntity|null|undefined} entity */
export function recordedPlanDate(entity){return entity?.expectedDate||entity?.due||entity?.target||entity?.targetDate||null;}
/** @param {DateEntity} entity @param {{date:string|null}[]} [children] @param {boolean} [ignoreOwn] @returns {PlanDate} */
export function resolveExpectedPlan(entity,children=[],ignoreOwn=false){const own=recordedPlanDate(entity);if(own&&!ignoreOwn)return {date:own,from:'own',count:0};let date=null,count=0;for(const child of children){if(!child.date)continue;count++;if(date===null||child.date>date)date=child.date;}return {date,from:count?'children':null,count};}
