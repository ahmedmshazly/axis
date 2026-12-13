import { useState } from 'react';
import { IdentityGlyph } from './Identity.js';
import { Button, Dialog, Field, Select, TextInput } from './ui/index.js';
import { HUES, TONES, OBJECT_NAMES, MODIFIER_NAMES } from '../identity/vocabulary.mjs';
import { defaultChoice, type IdentityChoice } from '../identity/registry.mjs';
import type { Hue, Identity } from '../identity/glyphs.mjs';

// Draft only: opening, previewing, resetting and cancelling do not write.
// The caller commits via the existing validated workspace save path.
export function IdentityPicker({ id, name, identity, stored, hue, inheritedHue, onSave, onClose }: {
  id: string; name: string; identity: Identity;
  stored: IdentityChoice | null | undefined;
  hue: Hue | null; inheritedHue?: Hue;
  onSave: (choice: IdentityChoice | null, hue: Hue | null) => boolean;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState<IdentityChoice>(stored ?? defaultChoice(id, identity.goal));
  const [family, setFamily] = useState<Hue | null>(hue);
  const [initial] = useState(()=>({stored:JSON.stringify(stored??null),hue}));
  const [familyTouched,setFamilyTouched] = useState(false);
  const [reset, setReset] = useState(false);
  const [error, setError] = useState('');
  const update = (patch: Partial<IdentityChoice>) => {setChoice(c => ({...c,...patch}));setReset(false);setError('');};
  const preview: Identity = {...choice, hue:(!identity.goal&&!familyTouched?hue:family) ?? inheritedHue ?? identity.hue, short:choice.alias.trim() || name, goal:identity.goal};
  const resetDraft = () => {setChoice(defaultChoice(id,identity.goal));setFamily(identity.goal?null:hue);setFamilyTouched(false);setReset(true);setError('');};
  const save = () => {
    if (choice.alias.trim().length>80) {setError('Use 80 characters or fewer for the short name.');return;}
    if (initial.stored!==JSON.stringify(stored??null) || (familyTouched&&initial.hue!==hue)) {
      setError('The saved identity changed while this editor was open. Cancel and reopen before applying another choice.');return;
    }
    if (onSave(reset?null:{...choice,alias:choice.alias.trim()},identity.goal||familyTouched?family:null)) onClose();
    else setError('The change was not accepted. Your selections are still here.');
  };
  return <Dialog title={identity.goal?'Goal identity':'Project identity'} onClose={onClose}>
    <form className="identity-picker" onSubmit={e=>{e.preventDefault();save();}}>
      <p className="muted">Choose a shape and a short name for recognising this work. Changes apply only when you save.</p>
      <div className="identity-picker-preview" aria-label="Identity preview">
        <IdentityGlyph identity={preview} size={46}/><span dir="auto">{preview.short}</span>
        <IdentityGlyph identity={preview} size={16}/>
      </div>
      <Field label="Short name" hint="Optional. Leave blank to follow the full name."><TextInput value={choice.alias} maxLength={80} dir="auto" onChange={alias=>update({alias})}/></Field>
      <fieldset className="identity-picker-group"><legend>Object</legend>
        <div className="identity-option-grid">{OBJECT_NAMES.map(object=><label key={object} className="identity-option">
          <input type="radio" name="identity-object" value={object} checked={choice.object===object} onChange={()=>update({object})}/>
          <IdentityGlyph identity={{...preview,object,goal:false}} size={19}/><span>{object}</span>
        </label>)}</div>
      </fieldset>
      <Field label="Modifier"><Select value={choice.modifier} onChange={v=>update({modifier:v as IdentityChoice['modifier']})} options={MODIFIER_NAMES.map(m=>[m,m] as const)}/></Field>
      <Field label="Colour family"><Select value={family??'inherit'} onChange={v=>{setFamily(v==='inherit'?null:v as Hue);setFamilyTouched(true);setReset(false);setError('');}} options={[...(identity.goal?[['inherit','Follow linked project (or slate)'] as const]:[]),...HUES.map(h=>[h,h] as const)]}/></Field>
      <Field label="Tone"><Select value={choice.tone} onChange={v=>update({tone:v as IdentityChoice['tone']})} options={TONES.map(t=>[t,t] as const)}/></Field>
      <Button className="button" onClick={resetDraft}>Reset to default</Button>
      {reset?<p role="status" className="muted">Default selected. Save changes to apply it.</p>:null}
      {error?<p role="alert" className="error-text">{error}</p>:null}
      <div className="modal-footer"><Button onClick={onClose}>Cancel</Button><Button type="submit" className="button primary">Save identity</Button></div>
    </form>
  </Dialog>;
}
