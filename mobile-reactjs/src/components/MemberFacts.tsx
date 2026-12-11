import React from 'react';
import { Briefcase, Home, MapPin, Phone, User } from 'feather-icons-react';
import './MemberFacts.css';

/* One consistent list of a member's details (phone, house, gender, work, address),
   using the same line icons as the rest of the app. */

interface Member {
  phone?: string;
  countryCode?: string;
  house?: string;
  gender?: string;
  occupation?: string;
  profession?: string;
  address?: string;
}

const capitalise = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const MemberFacts: React.FC<{ member: Member; className?: string }> = ({ member, className = '' }) => {
  const phone = member.phone ? `${member.countryCode && !member.phone.startsWith('+') ? `${member.countryCode} ` : ''}${member.phone}` : '';
  const work = member.occupation || member.profession;
  const rows: Array<{ key: string; icon: React.ReactNode; label: string; value: React.ReactNode }> = [];
  if (phone) rows.push({ key: 'phone', icon: <Phone size={16} />, label: 'Phone', value: <a href={`tel:${phone.replace(/\s+/g, '')}`}>{phone}</a> });
  if (member.house) rows.push({ key: 'house', icon: <Home size={16} />, label: 'House', value: member.house });
  if (member.gender) rows.push({ key: 'gender', icon: <User size={16} />, label: 'Gender', value: capitalise(member.gender) });
  if (work) rows.push({ key: 'work', icon: <Briefcase size={16} />, label: 'Profession', value: work });
  if (member.address) rows.push({ key: 'address', icon: <MapPin size={16} />, label: 'Address', value: member.address });
  if (!rows.length) return null;

  return (
    <dl className={`vk-facts ${className}`}>
      {rows.map(row => (
        <div key={row.key} className="vk-facts__row">
          <span className="vk-facts__icon" aria-hidden="true">{row.icon}</span>
          <dt className="vk-facts__label">{row.label}</dt>
          <dd className="vk-facts__value">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
};

export default MemberFacts;
