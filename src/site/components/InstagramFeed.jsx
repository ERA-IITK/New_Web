import { useEffect, useRef, useState } from 'react';

// The feed (Elfsight) is another company's script. It runs in a sandbox (public/instagram.html), where it cannot
// reach this page or the recruitment portal's sign-in. It is heavy, so it loads only when it is close to the screen.
const InstagramFeed = () => {
  const box = useRef(null);
  const frame = useRef(null);
  const [near, setNear] = useState(false);
  const [height, setHeight] = useState(200);
  const [open, setOpen] = useState(false); // a post is open and fills the screen
  const [side, setSide] = useState(0); // the room left and right of the feed

  const tellSide = () => frame.current?.contentWindow?.postMessage({ side }, '*');
  useEffect(tellSide, [side]);

  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      setNear(true);
      io.disconnect();
    }, { rootMargin: '800px 0px' });
    io.observe(box.current);
    const sizes = new ResizeObserver(() => setSide(box.current?.getBoundingClientRect().left ?? 0));
    sizes.observe(box.current);
    const resize = (e) => {
      const wanted = Number(e.data?.instagram);
      if (e.source !== frame.current?.contentWindow || !(wanted > 0)) return;
      setOpen(e.data.open === true);
      if (!e.data.open) setHeight(Math.min(wanted, 3000)); // the place it returns to keeps its size
    };
    window.addEventListener('message', resize);
    return () => {
      io.disconnect();
      sizes.disconnect();
      window.removeEventListener('message', resize);
    };
  }, []);

  return (
    <div ref={box} style={{ height }}>
      {near && (
        <iframe ref={frame} src="/instagram.html" title="ERA on Instagram" onLoad={tellSide} className={open ? 'fixed inset-0 z-[90] h-full w-full border-0' : 'block h-full border-0'}
          style={open ? undefined : { width: `calc(100% + ${side * 2}px)`, marginLeft: -side }}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" />
      )}
    </div>
  );
};

export default InstagramFeed;
