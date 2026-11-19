import { useState, useRef, useEffect } from 'react';
import api from '../../api/axios.js';

/* ── street address autocomplete (Photon / OpenStreetMap, no API key) ──
   The street address is stored privately (exact radius search, shown to trade
   pros only after booking). Picking a suggestion also fills ZIP and city. */
function fmtAddr(p) {
  const parts = [];
  if (p.housenumber && p.street) parts.push(`${p.housenumber} ${p.street}`);
  else if (p.street) parts.push(p.street);
  else if (p.name)   parts.push(p.name);
  if (p.city)     parts.push(p.city);
  if (p.state)    parts.push(p.state);
  if (p.postcode) parts.push(p.postcode);
  return parts.join(', ');
}

export default function AddressField({ value = '', onChange, onPick, inputCls, placeholder }) {
  const [query,   setQuery]   = useState(value);
  const [items,   setItems]   = useState([]);   // [{ label, zip, city }]
  const [busy,    setBusy]    = useState(false);
  const [hi,      setHi]      = useState(-1);
  const inputRef  = useRef(null);
  const skipRef   = useRef(true);   // skip the initial value and searches right after a pick

  useEffect(() => {
    if (skipRef.current) { skipRef.current = false; return; }
    const q = query.trim();
    if (q.length < 3) { setItems([]); setBusy(false); return; }

    let cancelled = false;
    setBusy(true);
    const tid = setTimeout(async () => {
      try {
        const { data } = await api.get('/address/autocomplete', { params: { q } });
        if (cancelled) return;
        const seen = new Set();
        const list = (data.features || [])
          .map((f) => ({ label: fmtAddr(f.properties), zip: f.properties.postcode || '', city: f.properties.city || '' }))
          .filter((x) => x.label && !seen.has(x.label) && seen.add(x.label));
        setItems(list); setHi(-1);
      } catch { if (!cancelled) setItems([]); }
      finally  { if (!cancelled) setBusy(false); }
    }, 400);
    return () => { cancelled = true; clearTimeout(tid); };
  }, [query]);

  useEffect(() => {
    const fn = (e) => { if (inputRef.current && !inputRef.current.parentNode.contains(e.target)) setItems([]); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  function onInput(e) {
    setQuery(e.target.value);
    onChange(e.target.value);
  }

  function pick(item) {
    skipRef.current = true;
    setQuery(item.label);
    onChange(item.label);
    onPick?.(item);
    setItems([]); setHi(-1);
  }

  function onKey(e) {
    if (e.key === 'ArrowDown')             { e.preventDefault(); setHi((h) => Math.min(h + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp')          { e.preventDefault(); setHi((h) => Math.max(h - 1, -1)); }
    else if (e.key === 'Enter' && hi >= 0) { e.preventDefault(); pick(items[hi]); }
    else if (e.key === 'Escape')             setItems([]);
  }

  return (
    <div className="relative">
      <style>{`@keyframes addr-spin{to{transform:rotate(360deg)}}`}</style>
      <div className="relative">
        <input
          ref={inputRef} type="text" autoComplete="off"
          value={query} onChange={onInput} onKeyDown={onKey}
          placeholder={placeholder} className={inputCls}
        />
        {busy && (
          <span aria-hidden style={{position:'absolute',right:12,top:'50%',marginTop:-7,width:14,height:14,border:'2px solid #f59e0b',borderTopColor:'transparent',borderRadius:'50%',animation:'addr-spin 0.65s linear infinite',display:'inline-block'}}/>
        )}
      </div>

      {items.length > 0 && (
        <ul style={{position:'absolute',top:'calc(100% + 4px)',left:0,right:0,maxHeight:260,overflowY:'auto',zIndex:50,background:'#fff',border:'1px solid #e2e8f0',borderRadius:12,boxShadow:'0 8px 30px rgba(0,0,0,.12)',fontSize:14,margin:0,padding:0,listStyle:'none'}}>
          {items.map((item, i) => (
            <li key={item.label}
              onMouseDown={(e) => { e.preventDefault(); pick(item); }}
              onMouseEnter={() => setHi(i)}
              style={{display:'flex',alignItems:'center',gap:8,padding:'10px 16px',cursor:'pointer',background:i===hi?'#fffbeb':'#fff',color:i===hi?'#92400e':'#334155',borderTop:i>0?'1px solid #f1f5f9':'none'}}>
              <span>📍</span>
              <span style={{lineHeight:1.3,overflowWrap:'anywhere'}}>{item.label}</span>
            </li>
          ))}
          <li style={{padding:'4px 16px',fontSize:10,color:'#94a3b8',borderTop:'1px solid #f1f5f9'}}>
            <a href="https://photon.komoot.io" target="_blank" rel="noreferrer" style={{textDecoration:'underline'}}>Photon / OpenStreetMap</a>
          </li>
        </ul>
      )}
    </div>
  );
}
