import React, { useState } from 'react';
import { Sthani, sthaniImageUrl } from '../services/api';
import './SthaniPortrait.css';

const ROMAN: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];

export const toRoman = (value: number): string => {
  let n = Math.max(1, Math.floor(value));
  let out = '';
  for (const [size, numeral] of ROMAN) {
    while (n >= size) { out += numeral; n -= size; }
  }
  return out;
};

/** Head-and-shoulders silhouette shown until a portrait is uploaded. */
const Silhouette = () => (
  <svg className="vk-portrait__silhouette" viewBox="0 0 120 150" aria-hidden="true">
    <circle cx="60" cy="56" r="24" />
    <path d="M14 150c2-34 21-52 46-52s44 18 46 52Z" />
  </svg>
);

interface Props {
  sthani: Pick<Sthani, 'imagePath' | 'name'>;
  /** Show the portrait in colour (used in the detail view); the gallery is monochrome. */
  colour?: boolean;
  /** Override the image (e.g. an unsaved upload preview). */
  src?: string | null;
  numeral?: string;
  className?: string;
}

/** Arch-topped portrait frame, echoing temple doorways. */
const SthaniPortrait: React.FC<Props> = ({ sthani, colour = false, src, numeral, className = '' }) => {
  const [failed, setFailed] = useState(false);
  const url = src !== undefined ? src : sthaniImageUrl(sthani);
  return (
    <div className={`vk-portrait${colour ? ' vk-portrait--colour' : ''} ${className}`}>
      {url && !failed
        ? <img src={url} alt={`Portrait of ${sthani.name}`} loading="lazy" onError={() => setFailed(true)} />
        : <Silhouette />}
      {numeral && <span className="vk-portrait__numeral" aria-hidden="true">{numeral}</span>}
    </div>
  );
};

export default SthaniPortrait;
