import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Clock, ExternalLink, Download, ArrowRight } from 'feather-icons-react';
import type { FeedEvent } from '../services/api';
import './EventCard.css';

/* ------------------------------------------------------------------ *
 * A calendar event shown in the feed: an illustrated banner (a pair of
 * nilavilakku lamps either side of a calendar leaf) or the event's own
 * photo, with a countdown, date and time, and quick actions.
 * ------------------------------------------------------------------ */

const parseDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

const formatTime = (value?: string | null) => {
  if (!value) return '';
  const [h, m] = value.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

export const countdownLabel = (key: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((parseDate(key).getTime() - today.getTime()) / 86400000);
  if (days === 0) return { text: 'Today', tone: 'now' as const };
  if (days === 1) return { text: 'Tomorrow', tone: 'soon' as const };
  if (days > 1 && days <= 60) return { text: `In ${days} days`, tone: 'soon' as const };
  if (days > 60) return { text: parseDate(key).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), tone: 'later' as const };
  return { text: days === -1 ? 'Yesterday' : 'Past event', tone: 'past' as const };
};

/** Downloads an .ics file so the event can be added to the phone's own calendar. */
const downloadIcs = (event: FeedEvent) => {
  const [y, m, d] = event.date.split('-');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const timed = (time: string) => `${y}${m}${d}T${time.replace(':', '')}00`;
  const nextDay = (() => { const next = parseDate(event.date); next.setDate(next.getDate() + 1); return `${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, '0')}${String(next.getDate()).padStart(2, '0')}`; })();
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Vakshesa//Family Directory//EN', 'BEGIN:VEVENT',
    `UID:${event.id}@vakshesa`, `DTSTAMP:${stamp}`,
    ...(event.startTime
      ? [`DTSTART:${timed(event.startTime)}`, `DTEND:${timed(event.endTime || event.startTime)}`]
      : [`DTSTART;VALUE=DATE:${y}${m}${d}`, `DTEND;VALUE=DATE:${nextDay}`]),
    `SUMMARY:${escape(event.title)}`,
    ...(event.description ? [`DESCRIPTION:${escape(event.description)}`] : []),
    ...(event.url ? [`URL:${event.url}`] : []),
    'END:VEVENT', 'END:VCALENDAR',
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${event.title.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-') || 'event'}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

/** Two lamps either side of a calendar leaf, under a halo of rays. Coloured by theme tokens. */
const EventIllustration: React.FC<{ month: string; day: string; weekday: string }> = ({ month, day, weekday }) => {
  const lamp = (cx: number) => (
    <g className="ev-art__lamp" key={cx}>
      <ellipse cx={cx} cy={168} rx={26} ry={5} className="ev-art__shadow" />
      <path d={`M${cx - 21} 166 L${cx + 21} 166 L${cx + 12} 151 L${cx - 12} 151 Z`} className="ev-art__metal" />
      <rect x={cx - 4} y={92} width={8} height={60} rx={2} className="ev-art__metal" />
      {[100, 111, 122, 133, 144].map(y => <rect key={y} x={cx - 7.5} y={y} width={15} height={3} rx={1.5} className="ev-art__metal" />)}
      <path d={`M${cx - 26} 86 Q${cx} 106 ${cx + 26} 86 Z`} className="ev-art__metal" />
      <rect x={cx - 28} y={83} width={56} height={4} rx={2} className="ev-art__metal" />
      <path d={`M${cx - 3} 83 Q${cx} 66 ${cx + 3} 83 Z`} className="ev-art__metal" />
      {[-21, 21].map(dx => (
        <path key={dx} className="ev-art__flame" style={{ transformOrigin: `${cx + dx}px 83px`, animationDelay: `${(cx + dx) % 7 * 0.11}s` }}
          d={`M${cx + dx} 83 C${cx + dx - 5} 76 ${cx + dx - 2} 70 ${cx + dx} 62 C${cx + dx + 2} 70 ${cx + dx + 5} 76 ${cx + dx} 83 Z`} />
      ))}
    </g>
  );
  const rays = Array.from({ length: 23 }, (_, i) => {
    const angle = Math.PI + (i / 22) * Math.PI;
    const r1 = 120;
    const r2 = i % 2 ? 150 : 168;
    return <line key={i} x1={200 + Math.cos(angle) * r1} y1={186 + Math.sin(angle) * r1} x2={200 + Math.cos(angle) * r2} y2={186 + Math.sin(angle) * r2} className="ev-art__ray" />;
  });
  return (
    <svg className="ev-art" viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="400" height="180" className="ev-art__bg" />
      {rays}
      {[64, 92].map(r => <path key={r} d={`M${200 - r} 186 A${r} ${r} 0 0 1 ${200 + r} 186`} className="ev-art__arc" />)}
      {lamp(92)}
      {lamp(308)}
      <g className="ev-art__leaf">
        <rect x={152} y={34} width={96} height={112} rx={12} className="ev-art__page" />
        <path d="M152 46 a12 12 0 0 1 12 -12 h72 a12 12 0 0 1 12 12 v18 h-96 Z" className="ev-art__band" />
        <circle cx={176} cy={34} r={4} className="ev-art__ring" />
        <circle cx={224} cy={34} r={4} className="ev-art__ring" />
        <text x={200} y={58} textAnchor="middle" className="ev-art__month">{month}</text>
        <text x={200} y={109} textAnchor="middle" className="ev-art__day">{day}</text>
        <text x={200} y={134} textAnchor="middle" className="ev-art__weekday">{weekday}</text>
      </g>
    </svg>
  );
};

interface Props {
  event: FeedEvent;
  postedBy?: string;
}

const EventCard: React.FC<Props> = ({ event, postedBy }) => {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const date = parseDate(event.date);
  const countdown = countdownLabel(event.date);
  const month = date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase();
  const day = String(date.getDate());
  const weekday = date.toLocaleDateString(undefined, { weekday: 'long' });
  const fullDate = date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const time = event.startTime ? `${formatTime(event.startTime)}${event.endTime ? ` – ${formatTime(event.endTime)}` : ''}` : 'All day';
  const long = event.description.length > 180;

  return (
    <article className={`ev-card ev-card--${countdown.tone}`} id={`event-${event.id}`}>
      <div className="ev-card__banner">
        {event.image ? (
          <>
            <img className="ev-card__photo" src={event.image} alt="" />
            <span className="ev-card__date-chip" aria-hidden="true"><b>{day}</b><small>{month}</small></span>
          </>
        ) : (
          <EventIllustration month={month} day={day} weekday={weekday} />
        )}
        <span className="ev-card__badge"><Calendar size={13} /> Family event</span>
        <span className={`ev-card__countdown ev-card__countdown--${countdown.tone}`}>{countdown.text}</span>
      </div>

      <div className="ev-card__body">
        <h3 className="ev-card__title">{event.title}</h3>
        <ul className="ev-card__meta">
          <li><Calendar size={15} aria-hidden="true" /> {fullDate}</li>
          <li><Clock size={15} aria-hidden="true" /> {time}</li>
        </ul>
        {event.description && (
          <p className={`ev-card__text${expanded || !long ? '' : ' is-clamped'}`}>
            {event.description}
          </p>
        )}
        {long && !expanded && <button type="button" className="ev-card__more" onClick={() => setExpanded(true)}>See more</button>}
        {postedBy && <p className="ev-card__by">Added by {postedBy}</p>}

        <div className="ev-card__actions">
          <button type="button" className="vk-btn vk-btn--sm" onClick={() => navigate(`/calendar?date=${event.date}`)}>
            View in calendar <ArrowRight size={15} />
          </button>
          {countdown.tone !== 'past' && (
            <button type="button" className="vk-btn vk-btn--ghost vk-btn--sm" onClick={() => downloadIcs(event)}>
              <Download size={15} /> Add to my calendar
            </button>
          )}
          {event.url && (
            <a className="vk-btn vk-btn--ghost vk-btn--sm" href={event.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={15} /> Link
            </a>
          )}
        </div>
      </div>
    </article>
  );
};

export default EventCard;
