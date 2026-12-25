// Saves a message from the home page contact form. Admins read it in the portal, Admin > Messages.
// A plain request, so the home page does not have to load the Supabase library.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;

const DOWN = 'The form is not working right now. Please email era@iitk.ac.in instead.';

export async function sendContact(form) {
  const args = {
    p_name: form.name, p_email: form.email, p_organization: form.organization, p_contact: form.contact, p_message: form.message,
  };
  let res;
  if (url && key) {
    res = await fetch(`${url}/rest/v1/rpc/send_contact`, {
      method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify(args),
    }).catch(() => null);
  } else if (import.meta.env.DEV) { // `npm run dev` without keys: the local demo database
    res = await fetch('/__demo/rpc', { method: 'POST', body: JSON.stringify({ name: 'send_contact', args }) });
  }
  if (res?.ok) return;
  const problem = await res?.json().catch(() => null);
  // P0001: the database says what to correct, for example the email address (the demo sends it as `error`).
  throw new Error((problem?.code === 'P0001' && problem.message) || problem?.error || DOWN);
}
