// Saves a message from the home page contact form. Admins read it in the portal, Admin > Messages.
// A plain request, so the home page does not have to load the Supabase library.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;

export async function sendContact(form) {
  const args = {
    p_name: form.name, p_email: form.email, p_organization: form.organization, p_contact: form.contact, p_message: form.message,
  };
  let res;
  if (url && key) {
    res = await fetch(`${url}/rest/v1/rpc/send_contact`, {
      method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify(args),
    });
  } else if (import.meta.env.DEV) { // `npm run dev` without keys: the local demo database
    res = await fetch('/__demo/rpc', { method: 'POST', body: JSON.stringify({ name: 'send_contact', args }) });
  } else {
    throw new Error('The form is not connected yet');
  }
  if (res.ok) return;
  const problem = await res.json().catch(() => ({}));
  throw new Error(problem.message ?? problem.error ?? `The server answered ${res.status}`);
}
