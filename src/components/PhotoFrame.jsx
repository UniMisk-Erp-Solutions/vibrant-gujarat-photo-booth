import { useState } from 'react';
import './PhotoFrame.css';

// Shows a whole photograph, portrait or landscape, as large as the space allows.
// The frame takes the photo's own shape, so nothing is cropped or stretched.
export default function PhotoFrame({ src, alt, className = '', children }) {
  const [ratio, setRatio] = useState(null);

  return (
    <div className={`photo-frame ${className}`}>
      <figure className={ratio ? 'is-loaded' : undefined} style={{ '--ratio': ratio ?? 1 }}>
        <img
          src={src}
          alt={alt}
          onLoad={({ target }) => setRatio(target.naturalWidth / target.naturalHeight)}
        />
        {children}
      </figure>
    </div>
  );
}
