// Pure access flow rules; no Firebase or storage dependency.
export const verificationSeconds = (availableAt, now=Date.now()) => Math.max(0,Math.ceil((availableAt-now)/1000));
export const mayResend = (busy, availableAt, now=Date.now()) => !busy && verificationSeconds(availableAt,now)===0;
// Same confirmation for absent accounts and actual successful reset requests.
export const resetIsIndistinguishable = error => error?.code === 'auth/user-not-found';
export const matchesSession = (current, expected) => Boolean(current && expected && current.uid===expected.uid);
