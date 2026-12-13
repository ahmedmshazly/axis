// PRIVATE reference only; never import from browser or API runtime.
import { OBJECTS, HUES } from '../../src/identity/glyphs.mjs';
/** @typedef {import('../../src/identity/glyphs.mjs').Identity} Identity */
/** @typedef {import('../../src/identity/glyphs.mjs').ObjectName} ObjectName */
/** @typedef {import('../../src/identity/glyphs.mjs').ModifierName} ModifierName */
/** @typedef {import('../../src/identity/glyphs.mjs').Hue} Hue */
/** @typedef {import('../../src/identity/glyphs.mjs').Tone} Tone */
/** @typedef {[string,string,ObjectName,ModifierName,Hue,Tone]} Assignment */
/** @type {Assignment[]} */
export const PROJECT_ASSIGNMENTS = [
 ['Axis Goals shipped and adopted','Axis','axis','ring','mint','deep'],
 ['Lenu first paying customers in Sohag','Lenu customers','person','coin','amber','mid'],
 ['EGSTATS / Project Genesis to first revenue','EGSTATS','grid','coin','blue','deep'],
 ['Proviso rebuilt to first recurring revenue','Proviso','cycle','coin','violet','mid'],
 ['Trace / Daily reliable for daily use','Trace / Daily','pulse','check','mint','mid'],
 ['HEIP dataset to first buyer','HEIP','tag','arrow','blue','soft'],
 ['Daily video production lines running','Daily video','film','arrow','rose','mid'],
 ['ahmdmshazly.me hire pages and daily writing','ahmdmshazly.me','pen','dot','rose','deep'],
 ['Agent income launch','Agent income','briefcase','spark','amber','deep'],
 ['Lenu site rebuild (riwa benchmark)','Lenu site','browser','cycle','blue','mid'],
 ['Inzira','Inzira','layers','ring','blue','soft'],
 ['Data jobs','Data jobs','tray','dot','blue','mid'],
 ['House study','House study','plot','dimension','slate','mid'],
 ['Decisions & security','Security','shield','check','slate','deep'],
 ['One Paper','One Paper','page','ring','rose','soft'],
 ['Alpha','Alpha','portico','arrow','slate','soft'],
 ['LENU brand renaissance and website transformation','LENU brand','spark','ring','violet','deep'],
];
/** @type {Assignment[]} */
export const GOAL_ASSIGNMENTS = [
 ['Proviso rebuilt to first recurring revenue','First recurring','cycle','check','violet','mid'],
 ['ahmdmshazly.me hire pages and daily writing','Hire pages live','pen','arrow','rose','mid'],
 ['Trace / Daily reliable for daily use','Daily reliable','pulse','dot','mint','mid'],
 ['Lenu first paying customers in Sohag','First customer','person','check','amber','mid'],
 ['One Paper research published','Paper published','page','arrow','rose','mid'],
 ['Decisions cleared, accounts confirmed safe','Accounts safe','shield','dot','slate','mid'],
 ['Alpha funding reference','Funding answer','portico','check','slate','mid'],
 ['Inzira frontend 2.0 shipped','Frontend 2.0','layers','arrow','blue','mid'],
 ['Agent income launch','Profile live','briefcase','coin','amber','mid'],
 ['Daily video production lines running','Lines running','film','check','rose','mid'],
 ['HEIP dataset to first buyer','First buyer','tag','check','blue','mid'],
 ['EGSTATS / Project Genesis to first revenue','First revenue','coin','check','blue','mid'],
 ['Axis Goals shipped and adopted','Live and adopted','axis','check','mint','mid'],
 ['Refinement, acceptance, release and final report','Released','page','check','violet','mid'],
 ['Commercial, product and technical engineering','Pages engineered','layers','check','violet','mid'],
 ['Website rebuilt: architecture, sections, motion, mobile','Site rebuilt','browser','arrow','violet','mid'],
 ['Brand renaissance, artwork and companion','Brand system','spark','check','violet','mid'],
 ['Discovery audit and creative direction','Direction chosen','eye','spark','violet','mid'],
 ['Sohag house ground truth','Ground truth','plot','check','slate','mid'],
 ['Data workflow collection jobs','Manifests complete','tray','check','blue','mid'],
 ['Lenu site rebuild (riwa benchmark)','Live at lenu.me','browser','check','blue','mid'],
];
/** @param {Assignment} row @param {boolean} goal @returns {Identity} */
export function fromAssignment(row,goal=false) {
 const [,short,object,modifier,hue,tone]=row;
 return {short,object,modifier,hue,tone,goal};
}
