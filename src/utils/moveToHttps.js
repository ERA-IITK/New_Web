// The address also answers without encryption (http://). Until that is switched off in Cloudflare, move people over.
export const moveToHttps = () => {
  if (location.protocol === 'http:' && location.hostname === 'era.sntiitk.co.in') location.replace(`https:${location.href.slice(5)}`);
};
