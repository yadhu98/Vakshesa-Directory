

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Search, ChevronRight, Phone, Mail, UserPlus, Copy, Check, X } from 'feather-icons-react';
import AppHeader from '../components/AppHeader';
import { userService, inviteService, isAdminUser, relationshipService, getCurrentUser } from '../services/api';
import FamilyTreeVisualization from '../components/FamilyTreeVisualization';
import { findRelationshipPath } from '../components/familyTreeKinship';
import './DirectoryScreen.css';
import MemberFacts from '../components/MemberFacts';

// Shared API base URL logic lives in services/api.ts — do not hardcode a
// different default here or invites will hit production while auth hits local
// (which surfaces as "Invalid token").

type House = 'All' | 'Kadannamanna' | 'Ayiranazhi' | 'Aripra' | 'Mankada';

interface Member {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  house?: string;
  profilePicture?: string;
  address?: string;
  occupation?: string;
  gender?: string;
  generation?: number;
  role?: string;
  linkedin?: string;
  instagram?: string;
  facebook?: string;
}

const colors = {
  primary: 'var(--ink)',
  white: 'var(--paper)',
  gray: {
    light: 'var(--subtle)',
    border: 'var(--line)',
    medium: 'var(--gray-400)',
    dark: 'var(--muted)',
  },
};

const DirectoryScreen: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isAdmin = isAdminUser();
  const [members, setMembers] = useState<Member[]>([]);
  const [filteredMembers, setFilteredMembers] = useState<Member[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHouse, setSelectedHouse] = useState<House>('All');
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [profileOpenedFromTree, setProfileOpenedFromTree] = useState(false);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [familyTreeData, setFamilyTreeData] = useState<any>(null);
  const [familyTreeFocus, setFamilyTreeFocus] = useState<{ id: string; name: string } | null>(null);
  const [familyTreeLoading, setFamilyTreeLoading] = useState(false);
  const [familyTreeError, setFamilyTreeError] = useState('');
  const [familyModalVisible, setFamilyModalVisible] = useState(false);
  const [memberRelationships, setMemberRelationships] = useState<any[]>([]);
  const [memberRelationshipsLoading, setMemberRelationshipsLoading] = useState(false);
  const [howRelatedModalVisible, setHowRelatedModalVisible] = useState(false);
  const [howRelatedData, setHowRelatedData] = useState<any>(null);
  const [howRelatedLoading, setHowRelatedLoading] = useState(false);
  const [howRelatedError, setHowRelatedError] = useState('');
  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const [inviteCopied, setInviteCopied] = useState(false);
  const [relationshipNote, setRelationshipNote] = useState('');
  const [relationshipError, setRelationshipError] = useState('');
  const [inviteCreating, setInviteCreating] = useState(false);

  const houses: House[] = ['All', 'Kadannamanna', 'Mankada', 'Ayiranazhi', 'Aripra'];
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [toolbarStuck, setToolbarStuck] = useState(false);
  const houseCounts = useMemo(() => {
    const counts: Record<string, number> = { All: members.length };
    members.forEach((member: Member) => { if (member.house) counts[member.house] = (counts[member.house] || 0) + 1; });
    return counts;
  }, [members]);

  // Search + house filters stay pinned under the header; add a soft edge once they are stuck.
  useEffect(() => {
    const scroller = document.getElementById('root');
    if (!scroller) return;
    const onScroll = () => {
      const toolbar = toolbarRef.current;
      const header = document.querySelector('.vk-header');
      if (!toolbar || !header) return;
      setToolbarStuck(scroller.scrollTop > 4 && toolbar.getBoundingClientRect().top <= header.getBoundingClientRect().bottom + 1);
    };
    onScroll();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setLoading(true);
    userService.searchUsers('', 1000)
      .then(res => {
        const sortedResults = (res.data.results || []).sort((a: Member, b: Member) => {
          const nameA = `${a.firstName} ${a.lastName}`.toLowerCase();
          const nameB = `${b.firstName} ${b.lastName}`.toLowerCase();
          return nameA.localeCompare(nameB);
        });
        setMembers(sortedResults);
        setFilteredMembers(sortedResults);
      })
      .catch(() => {
        setMembers([]);
        setFilteredMembers([]);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!searchQuery && selectedHouse === 'All') {
      setFilteredMembers(members);
    } else {
      let filtered = members;
      
      // Filter by house
      if (selectedHouse !== 'All') {
        filtered = filtered.filter((m: Member) => m.house === selectedHouse);
      }
      
      // Filter by search query
      if (searchQuery) {
        filtered = filtered.filter((m: Member) =>
          `${m.firstName} ${m.lastName}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.phone?.toLowerCase().includes(searchQuery.toLowerCase())
        );
      }
      
      // Sort alphabetically by name
      filtered = filtered.sort((a: Member, b: Member) => {
        const nameA = `${a.firstName} ${a.lastName}`.toLowerCase();
        const nameB = `${b.firstName} ${b.lastName}`.toLowerCase();
        return nameA.localeCompare(nameB);
      });
      
      setFilteredMembers(filtered);
    }
  }, [searchQuery, selectedHouse, members]);

  const getInitials = (firstName: string, lastName: string) => {
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  };

  const handleMemberClick = useCallback((member: Member) => {
    setSelectedMember(member);
    setModalVisible(true);
    setMemberRelationships([]);
    setMemberRelationshipsLoading(true);
    relationshipService.getProfileRelationships(member._id)
      .then(response => setMemberRelationships(response.data.relationships || []))
      .catch(() => setMemberRelationships([]))
      .finally(() => setMemberRelationshipsLoading(false));
  }, []);

  const openTreeMember = (member: Member) => {
    setProfileOpenedFromTree(true);
    handleMemberClick(member);
  };

  const closeMemberModal = () => {
    setModalVisible(false);
    setProfileOpenedFromTree(false);
  };

  useEffect(() => {
    const state = location.state as { openMemberId?: string } | null;
    const memberId = state?.openMemberId;
    if (!memberId) return;

    // Consume the navigation request so refresh/back won't reopen the modal.
    navigate('/directory', { replace: true, state: null });
    userService.getUserProfile(memberId)
      .then(response => {
        const member = response.data?.user || response.data;
        if (member && (member._id || member.id)) {
          handleMemberClick({ ...member, _id: String(member._id || member.id) });
        }
      })
      .catch(() => undefined);
  }, [location.key, location.state, navigate, handleMemberClick]);

  const openFamilyTree = () => {
    setProfileOpenedFromTree(false);
    if (selectedMember) setFamilyTreeFocus({
      id: String(selectedMember._id || (selectedMember as any).id || ''),
      name: `${selectedMember.firstName} ${selectedMember.lastName}`.trim(),
    });
    setFamilyModalVisible(true);
    setFamilyTreeError('');
    setFamilyTreeLoading(true);
    relationshipService.getFamilyTree()
      .then(response => setFamilyTreeData(response.data))
      .catch(error => setFamilyTreeError(error?.response?.data?.message || 'Could not load family relationships.'))
      .finally(() => setFamilyTreeLoading(false));
  };

  const openHowRelated = async () => {
    if (!selectedMember) return;
    setProfileOpenedFromTree(false);
    const viewer = getCurrentUser();
    const viewerId = String(viewer?._id || viewer?.id || '');
    if (!viewerId) {
      setHowRelatedError('Could not identify the signed-in member. Please sign in again.');
      setHowRelatedData(null);
      setHowRelatedModalVisible(true);
      return;
    }
    setHowRelatedModalVisible(true);
    setHowRelatedLoading(true);
    setHowRelatedError('');
    setHowRelatedData(null);
    try {
      const response = await relationshipService.getFamilyTree();
      const tree = response.data;
      const links = tree.relationships || [];
      const targetId = String(selectedMember._id);
      const path = findRelationshipPath(viewerId, targetId, tree.members || [], links);
      if (!path) {
        setHowRelatedError(`No relationship path is recorded between you and ${selectedMember.firstName} ${selectedMember.lastName}.`);
        return;
      }
      setHowRelatedData({
        members: (tree.members || []).filter((member: any) => path.userIds.includes(String(member._id))),
        relationships: path.relationships,
        relationshipPath: path.userIds,
      });
    } catch (error: any) {
      setHowRelatedError(error?.response?.data?.message || 'Could not load your direct relationship.');
    } finally {
      setHowRelatedLoading(false);
    }
  };

  const openInviteModal = () => {
    const token = localStorage.getItem('authToken');
    if (!token) {
      alert('Please log in to generate invite links.');
      return;
    }
    setRelationshipNote('');
    setRelationshipError('');
    setInviteLink('');
    setInviteCopied(false);
    setInviteModalVisible(true);
  };

  const closeInviteModal = () => {
    setInviteModalVisible(false);
    setInviteCopied(false);
    setInviteLink('');
    setRelationshipNote('');
    setRelationshipError('');
    setInviteCreating(false);
  };

  const generateInviteLink = async () => {
    const note = relationshipNote.trim();
    if (!note) {
      setRelationshipError('Please explain the relationship of the invitee with Vakshesa.');
      return;
    }
    setRelationshipError('');
    setInviteCreating(true);
    try {
      const response = await inviteService.createInvite({ relationshipNote: note });
      const token = response.data?.token || (response.data?.inviteLink ? new URL(response.data.inviteLink, window.location.origin).searchParams.get('invite') : null);
      if (!token) throw new Error('The server did not return an invitation token');
      setInviteLink(`${window.location.origin}/register?invite=${encodeURIComponent(token)}`);
    } catch (error: any) {
      console.error('Failed to generate invite:', error);
      const errorMessage = error?.response?.data?.message || 'Failed to generate invite link. Please try again.';
      alert(errorMessage);
    } finally {
      setInviteCreating(false);
    }
  };

  const copyInviteLink = () => {
    navigator.clipboard.writeText(inviteLink);
    setInviteCopied(true);
    setTimeout(() => setInviteCopied(false), 2000);
  };

  const shareOnWhatsApp = () => {
    const message = `Join the Vakshesa Family Directory! Register using this invite link: ${inviteLink}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  return (
    <div style={{ background: 'var(--canvas)', minHeight: '100vh' }}>
      <AppHeader 
        title="Directory" 
        showInviteButton={true}
        onInvite={openInviteModal}
      />
      <div ref={toolbarRef} className={`dir-toolbar${toolbarStuck ? ' is-stuck' : ''}`}>
        <label className="dir-search">
          <Search size={18} className="dir-search__icon" aria-hidden="true" />
          <input
            type="search"
            enterKeyHint="search"
            placeholder="Search by name, email or phone"
            aria-label="Search members"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button type="button" className="dir-search__clear" onClick={() => setSearchQuery('')} aria-label="Clear search">
              <X size={14} />
            </button>
          )}
        </label>

        <div className="dir-chips" role="tablist" aria-label="Filter by house">
          {houses.map(house => {
            const isSelected = selectedHouse === house;
            return (
              <button
                key={house}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`dir-chip${isSelected ? ' is-selected' : ''}`}
                onClick={() => {
                  setSelectedHouse(house);
                  const scroller = document.getElementById('root');
                  if (scroller && toolbarStuck && toolbarRef.current) {
                    // keep the list's start in view after changing the filter, like other apps
                    scroller.scrollTo({ top: Math.max(0, toolbarRef.current.offsetTop - 70), behavior: 'smooth' });
                  }
                }}
              >
                {house}
                {houseCounts[house] !== undefined && <span className="dir-chip__count">{houseCounts[house] || 0}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ padding: '14px 16px 16px' }}>
        {loading ? (
          <div className="dir-empty">Loading members…</div>
        ) : (
          <>
          <p className="dir-count">{filteredMembers.length} {filteredMembers.length === 1 ? 'member' : 'members'}{selectedHouse !== 'All' ? ` · ${selectedHouse}` : ''}</p>
          <ul className="dir-list">
            {filteredMembers.map((member: Member) => {
              const subtitle = [member.house, member.occupation].filter(Boolean).join(' · ');
              return (
                <li key={member._id} className="dir-member">
                  <button type="button" className="dir-member__button" onClick={() => handleMemberClick(member)} aria-label={`Open ${member.firstName} ${member.lastName}`}>
                    {member.profilePicture ? (
                      <img className="dir-member__avatar" src={member.profilePicture} alt="" />
                    ) : (
                      <span className="dir-member__avatar dir-member__avatar--initials" aria-hidden="true">{member.firstName[0]}{member.lastName[0]}</span>
                    )}
                    <span className="dir-member__text">
                      <span className="dir-member__name">{member.firstName} {member.lastName}</span>
                      {subtitle && <span className="dir-member__sub">{subtitle}</span>}
                      {member.email && <span className="dir-member__email">{member.email}</span>}
                    </span>
                    <ChevronRight size={18} color="currentColor" className="dir-member__chevron" />
                  </button>
                </li>
              );
            })}
            {filteredMembers.length === 0 && (
              <li className="dir-empty">No members found.</li>
            )}
          </ul>
          </>
        )}
      </div>

      {/* Member Details Modal */}
      {modalVisible && selectedMember && (
        <div className="vk-overlay" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: profileOpenedFromTree ? 1400 : 1000 }}>
          <div style={{ background: colors.white, borderRadius: 16, width: 'calc(100vw - 32px)', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box', boxShadow: '0 2px 16px rgba(0,0,0,0.12)', padding: 24, position: 'relative' }}>
            {/* Close X button in top right */}
            <button 
              onClick={closeMemberModal}
              style={{ 
                position: 'absolute', 
                top: 12, 
                right: 12, 
                width: 32, 
                height: 32, 
                borderRadius: '50%', 
                border: 'none', 
                background: colors.gray.light, 
                cursor: 'pointer', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                transition: 'background 0.2s'
              }}
              onMouseOver={(e) => e.currentTarget.style.background = colors.gray.border}
              onMouseOut={(e) => e.currentTarget.style.background = colors.gray.light}
            >
              <X size={18} color="currentColor" style={{ color: colors.gray.dark }} />
            </button>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 16 }}>
              {selectedMember.profilePicture ? (
                <img
                  src={selectedMember.profilePicture}
                  alt={`${selectedMember.firstName} ${selectedMember.lastName}`}
                  style={{
                    width: 80,
                    height: 80,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '3px solid var(--ink)',
                    marginBottom: 12,
                  }}
                />
              ) : (
                <div style={{
                  width: 80,
                  height: 80,
                  borderRadius: '50%',
                  background: colors.primary,
                  color: colors.white,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 32,
                  fontWeight: 700,
                  marginBottom: 12,
                  border: '3px solid var(--ink)',
                }}>
                  {getInitials(selectedMember.firstName, selectedMember.lastName)}
                </div>
              )}
              <div style={{ fontWeight: 700, fontSize: 20, color: colors.primary, marginBottom: 4 }}>{selectedMember.firstName} {selectedMember.lastName}</div>
              <div style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 8 }}>{selectedMember.email}</div>
              <div style={{ fontSize: 13, color: 'var(--gray-400)', marginBottom: 8 }}>{selectedMember.role ? selectedMember.role.charAt(0).toUpperCase() + selectedMember.role.slice(1) : 'Member'}</div>
              {isAdmin && (
                <button
                  onClick={() => { closeMemberModal(); navigate(`/profile/${selectedMember._id}`); }}
                  style={{ marginTop: 4, padding: '8px 14px', borderRadius: 8, border: '1px solid var(--ink)', background: 'var(--paper)', color: 'var(--ink)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
                >
                  Open full profile
                </button>
              )}
            </div>
            <MemberFacts member={selectedMember as any} />
            <section aria-label="Family relationships" style={{ margin: '16px 0', padding: 12, border: '1px solid var(--line)', borderRadius: 12, background: 'var(--paper)' }}>
              <h3 style={{ margin: '0 0 8px', fontSize: 18, color: 'var(--ink)' }}>Family</h3>
              {memberRelationshipsLoading ? <p style={{ margin: 0, color: 'var(--faint)', fontSize: 13 }}>Loading relationships…</p> : memberRelationships.filter((relationship: any) => !relationship.derived).length ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>{memberRelationships.filter((relationship: any) => !relationship.derived).map((relationship: any) => <span key={`${relationship.user._id}-${relationship.type}`} style={{ padding: '5px 9px', border: '1px solid var(--line)', borderRadius: 999, background: 'var(--subtle)', color: 'var(--gray-700)', fontSize: 12 }}><strong>{relationship.label}</strong> · {relationship.user.firstName} {relationship.user.lastName}</span>)}</div> : <p style={{ margin: '0 0 12px', color: 'var(--faint)', fontSize: 13 }}>No direct family relationships added yet.</p>}
              <button type="button" onClick={openHowRelated} style={{ width: '100%', marginBottom: 8, padding: '10px 12px', border: '1px solid var(--line)', borderRadius: 9, background: 'var(--paper)', color: 'var(--ink)', fontWeight: 600, cursor: 'pointer' }}>How is this person related to me?</button>
              <button type="button" onClick={openFamilyTree} style={{ width: '100%', padding: '10px 12px', border: 0, borderRadius: 9, background: 'var(--ink)', color: 'var(--paper)', fontWeight: 600, cursor: 'pointer' }}>Open family tree</button>
            </section>
            {(selectedMember.linkedin || selectedMember.instagram || selectedMember.facebook) && (
              <div style={{ marginBottom: 16, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)', marginBottom: 8 }}>Social Media</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {selectedMember.linkedin && (
                    <a href={selectedMember.linkedin} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14, color: '#0077B5', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
                      LinkedIn
                    </a>
                  )}
                  {selectedMember.instagram && (
                    <a href={selectedMember.instagram} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14, color: '#E4405F', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
                      Instagram
                    </a>
                  )}
                  {selectedMember.facebook && (
                    <a href={selectedMember.facebook} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14, color: '#1877F2', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
                      Facebook
                    </a>
                  )}
                </div>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <a 
                href={`https://wa.me/${selectedMember.phone?.replace(/[^0-9]/g, '')}`} 
                target="_blank" 
                rel="noopener noreferrer"
                style={{ 
                  flex: 1, 
                  padding: '10px 0', 
                  borderRadius: 8, 
                  border: 'none', 
                  background: '#25D366', 
                  color: 'var(--on-accent)', 
                  fontWeight: 600, 
                  fontSize: 13, 
                  cursor: 'pointer', 
                  textAlign: 'center', 
                  textDecoration: 'none', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  gap: 4 
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
                </svg>
                WhatsApp
              </a>
              <a href={`tel:${selectedMember.phone}`} style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: 'none', background: colors.primary, color: colors.white, fontWeight: 600, fontSize: 15, cursor: 'pointer', textAlign: 'center', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Phone size={18} />Call</a>
              <a href={`mailto:${selectedMember.email}`} style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: 'none', background: colors.primary, color: colors.white, fontWeight: 600, fontSize: 15, cursor: 'pointer', textAlign: 'center', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Mail size={18} />Email</a>
            </div>
          </div>
        </div>
      )}

      {familyModalVisible && selectedMember && (
        <div className="vk-overlay" role="presentation" onClick={() => setFamilyModalVisible(false)} style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12, background: 'rgba(0,0,0,.68)' }}>
            <div role="dialog" aria-modal="true" aria-label={`${familyTreeFocus?.name || selectedMember.firstName}'s family tree`} onClick={event => event.stopPropagation()} style={{ width: '98vw', maxWidth: 1500, height: '92vh', maxHeight: '92vh', overflow: 'auto', boxSizing: 'border-box', padding: 20, borderRadius: 16, background: 'var(--paper)', boxShadow: '0 8px 36px rgba(0,0,0,.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}><div><h2 style={{ margin: 0, fontSize: 22 }}>Family tree</h2><p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>Centered on {familyTreeFocus?.name || `${selectedMember.firstName} ${selectedMember.lastName}`}</p></div><button type="button" aria-label="Close family tree" onClick={() => setFamilyModalVisible(false)} style={{ width: 38, height: 38, border: 0, borderRadius: '50%', background: 'var(--subtle)', display: 'grid', placeItems: 'center', color: 'var(--ink)', cursor: 'pointer' }}><X size={18} /></button></div>
            {familyTreeLoading ? <p style={{ color: 'var(--faint)' }}>Loading family tree…</p> : familyTreeError ? <p role="alert" style={{ color: 'var(--danger)' }}>{familyTreeError}</p> : <FamilyTreeVisualization data={familyTreeData} focusUserId={familyTreeFocus?.id || String(selectedMember._id || (selectedMember as any).id || '')} initialZoom={.75} heading="" description="" onSelectMember={openTreeMember} />}
          </div>
        </div>
      )}

      {howRelatedModalVisible && selectedMember && (
        <div className="vk-overlay" role="presentation" onClick={() => setHowRelatedModalVisible(false)} style={{ position: 'fixed', inset: 0, zIndex: 1300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(0,0,0,.68)' }}>
          <div role="dialog" aria-modal="true" aria-label="How this person is related to you" onClick={event => event.stopPropagation()} style={{ width: 'min(920px, 96vw)', maxHeight: '90vh', overflow: 'auto', boxSizing: 'border-box', padding: 20, borderRadius: 16, background: 'var(--paper)', boxShadow: '0 8px 36px rgba(0,0,0,.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}><div><h2 style={{ margin: 0, fontSize: 22 }}>How is this person related to me?</h2><p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>Trace the recorded family links to {selectedMember.firstName} {selectedMember.lastName}.</p></div><button type="button" aria-label="Close relationship visualization" onClick={() => setHowRelatedModalVisible(false)} style={{ width: 38, height: 38, flex: '0 0 38px', border: 0, borderRadius: '50%', background: 'var(--subtle)', display: 'grid', placeItems: 'center', color: 'var(--ink)', cursor: 'pointer' }}><X size={18} /></button></div>
            {howRelatedLoading ? <p style={{ color: 'var(--faint)' }}>Loading relationship…</p> : howRelatedError ? <p role="status" style={{ color: 'var(--muted)' }}>{howRelatedError}</p> : howRelatedData && <FamilyTreeVisualization data={howRelatedData} focusUserId={String(getCurrentUser()?._id || getCurrentUser()?.id || '')} relationshipPath={howRelatedData.relationshipPath} initialZoom={.85} showSiblingConnections heading="" description="" onSelectMember={openTreeMember} />}
          </div>
        </div>
      )}

      {/* Invite Link Modal */}
      {inviteModalVisible && (
        <div className="vk-overlay" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div role="dialog" aria-modal="true" aria-labelledby="invite-modal-title" style={{ position: 'relative', background: colors.white, borderRadius: 16, minWidth: 300, maxWidth: 400, boxShadow: '0 2px 16px rgba(0,0,0,0.12)', padding: 24 }}>
            <button type="button" aria-label="Close invitation dialog" onClick={closeInviteModal} style={{ position: 'absolute', top: 10, right: 10, width: 30, height: 30, display: 'grid', placeItems: 'center', padding: 0, border: 0, borderRadius: '50%', background: 'var(--subtle)', color: colors.gray.dark, cursor: 'pointer' }}><X size={17} /></button>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16, gap: 8, paddingRight: 24 }}>
              <UserPlus size={24} color="currentColor" style={{ color: colors.primary }} />
              <h3 id="invite-modal-title" style={{ margin: 0, fontSize: 20, fontWeight: 700, color: colors.primary }}>Invite New Member</h3>
            </div>
            <p style={{ color: colors.gray.dark, fontSize: 14, marginBottom: 16 }}>
              Share this link with someone you'd like to invite to the Vakshesa Directory. The link is valid for 7 days.
            </p>
            <p style={{ color: 'var(--danger)', fontSize: 13, fontWeight: 600, margin: '0 0 8px' }}>
              Kindly explain relationship of the invitee with Vakshesa - this will help our admins vet who has access to this directory *
            </p>
            <textarea
              value={relationshipNote}
              onChange={(e) => { setRelationshipNote(e.target.value); if (relationshipError) setRelationshipError(''); }}
              placeholder="e.g. My cousin, son of ..."
              rows={3}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: 12,
                borderRadius: 8,
                border: `1px solid ${relationshipError ? 'var(--danger)' : colors.gray.border}`,
                fontSize: 14,
                marginBottom: 4,
                resize: 'vertical',
              }}
            />
            {relationshipError && (
              <p style={{ color: 'var(--danger)', fontSize: 12, margin: '0 0 8px' }}>{relationshipError}</p>
            )}
            {!inviteLink ? (
              <button
                onClick={generateInviteLink}
                disabled={inviteCreating}
                style={{
                  width: '100%',
                  padding: '12px 0',
                  borderRadius: 8,
                  border: 'none',
                  background: inviteCreating ? colors.gray.border : colors.primary,
                  color: colors.white,
                  fontWeight: 600,
                  fontSize: 15,
                  cursor: inviteCreating ? 'not-allowed' : 'pointer',
                  marginBottom: 16,
                }}
              >
                {inviteCreating ? 'Generating...' : 'Generate Invite Link'}
              </button>
            ) : (
              <div style={{
                background: colors.gray.light,
                padding: 12,
                borderRadius: 8,
                border: `1px solid ${colors.gray.border}`,
                marginBottom: 16,
                wordBreak: 'break-all',
                fontSize: 13,
                color: colors.gray.dark,
              }}>
                {inviteLink}
              </div>
            )}
            {inviteLink && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  onClick={shareOnWhatsApp}
                  style={{
                    width: '100%',
                    padding: '12px 0',
                    borderRadius: 8,
                    border: 'none',
                    background: '#25D366',
                    color: 'var(--on-accent)',
                    fontWeight: 600,
                    fontSize: 15,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" fill="currentColor"/>
                  </svg>
                  Share on WhatsApp
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    onClick={closeInviteModal}
                    style={{
                      flex: 1,
                      padding: '12px 0',
                      borderRadius: 8,
                      border: `1px solid ${colors.gray.border}`,
                      background: colors.white,
                      color: colors.primary,
                      fontWeight: 600,
                      fontSize: 15,
                      cursor: 'pointer'
                    }}
                  >
                    Close
                  </button>
                  <button
                    onClick={copyInviteLink}
                    style={{
                      flex: 1,
                      padding: '12px 0',
                      borderRadius: 8,
                      border: 'none',
                      background: colors.primary,
                      color: colors.white,
                      fontWeight: 600,
                      fontSize: 15,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    {inviteCopied ? (
                      <>
                        <Check size={18} />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy size={18} />
                        Copy Link
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DirectoryScreen;
