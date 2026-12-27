import React, { useEffect } from 'react';
import { checkForUpdate, useUpdated } from './updated';

/** Never refreshes by itself: someone may have picked a file or be in the middle of a sentence. */
export default function UpdateNotice() {
  const updated = useUpdated();
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') checkForUpdate(); };
    const missing = () => checkForUpdate(true); // a part of the old portal that is no longer online
    document.addEventListener('visibilitychange', on);
    window.addEventListener('vite:preloadError', missing);
    const timer = setInterval(on, 120000);
    return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('vite:preloadError', missing); clearInterval(timer); };
  }, []);
  return (
    <div role="status" className="updated">
      {updated && <p className="note-bar">The portal was updated. Finish what you are typing, then refresh. <button type="button" className="plain" onClick={() => location.reload()}>Refresh now</button></p>}
    </div>
  );
}
