import React, { useState, useEffect } from 'react';
import AssistantToggle from '../components/assistant/AssistantToggle';
import { useLocation, useNavigate } from 'react-router-dom';
import AppHeader from '../components/AppHeader';
import { userService } from '../services/api';
import { authService } from '../services/api';
import ImageCropper from '../components/ImageCropper';
import { Camera, Eye, EyeOff } from 'feather-icons-react';
import FamilyRelationshipsPanel from '../components/FamilyRelationshipsPanel';
import Select from '../components/Select';
import { COUNTRY_CODES, countryCodeShort } from '../utils/countryCodes';

interface EditForm {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  countryCode: string;
  gender: string;
  house: string;
  occupation: string;
  address: string;
  linkedin: string;
  instagram: string;
  facebook: string;
  profilePicture?: string;
}

// The privacy-controlled fields exposed on this form, and whether each starts out
// private when the user has never chosen a value. Mirrors the backend defaults.
const PRIVATE_BY_DEFAULT: Record<string, boolean> = {
  profilePicture: false, email: true, phone: true, countryCode: true, address: true,
  occupation: false, linkedin: true, instagram: true, facebook: true,
};

const EditProfileScreen: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [privacyDirty, setPrivacyDirty] = useState(false);
  const [privacySettings, setPrivacySettings] = useState<Record<string, 'family' | 'private'>>({});
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [showCropper, setShowCropper] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'family'>((location.state as any)?.activeTab === 'family' ? 'family' : 'details');
  const [profileIdentity, setProfileIdentity] = useState<{ _id: string; firstName: string; lastName: string } | null>(null);
  const [form, setForm] = useState<EditForm>({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    countryCode: '+91',
    gender: 'male',
    house: 'Kadannamanna',
    occupation: '',
    address: '',
    linkedin: '',
    instagram: '',
    facebook: '',
  });

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        // Get user data from localStorage
        const userDataStr = localStorage.getItem('userData');
        if (!userDataStr) {
          console.error('No user data found');
          setLoading(false);
          return;
        }
        
        const userData = JSON.parse(userDataStr);
        const userId = userData._id || userData.id;
        
        if (!userId) {
          console.error('No user ID found');
          setLoading(false);
          return;
        }
        
        const res = await userService.getUserProfile(userId);
        const user = res?.data || {};
        setProfileIdentity({ _id: String(userId), firstName: user.firstName || '', lastName: user.lastName || '' });
        setPrivacySettings(user.privacySettings || {
          email: 'private', phone: 'private', countryCode: 'private', dateOfBirth: 'private',
          gender: 'private', address: 'private', notes: 'private', linkedin: 'private',
          instagram: 'private', facebook: 'private', marriageDate: 'private', deathDate: 'private',
          firstName: 'family', lastName: 'family', profilePicture: 'family', house: 'family',
          occupation: 'family', generation: 'family', isAlive: 'family', fatherId: 'family',
          motherId: 'family', spouseId: 'family', children: 'family',
        });
        
        setForm({
          firstName: user.firstName || '',
          lastName: user.lastName || '',
          email: user.email || '',
          phone: user.phone || '',
          countryCode: user.countryCode || '+91',
          gender: user.gender || 'male',
          house: user.house || 'Kadannamanna',
          occupation: user.occupation || '',
          address: user.address || '',
          linkedin: user.linkedin || '',
          instagram: user.instagram || '',
          facebook: user.facebook || '',
          profilePicture: user.profilePicture || '',
        });
      } catch (err) {
        console.error('Error loading profile:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value } as EditForm));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const userDataStr = localStorage.getItem('userData');
      const userData = userDataStr ? JSON.parse(userDataStr) : null;
      const userId = userData?._id || localStorage.getItem('userId');
      
      if (!userId) throw new Error('User not found');
      
      const response = await userService.updateUserProfile(userId, form);
      
      // Update localStorage with new data - response.data is the updated user object
      if (response?.data) {
        localStorage.setItem('userData', JSON.stringify(response.data));
        // Trigger event to refresh AppHeader
        window.dispatchEvent(new Event('profileUpdated'));
      }
      
      if (privacyDirty) {
        const allowed: Record<string, 'family' | 'private'> = {};
        Object.keys(PRIVATE_BY_DEFAULT).forEach(key => {
          if (privacySettings[key]) allowed[key] = privacySettings[key];
        });
        // These four have no privacy toggle, so they are always shared with the family.
        ['firstName', 'lastName', 'house', 'gender'].forEach(key => { allowed[key] = 'family'; });
        const privacyResponse = await authService.updatePrivacySettings(allowed);
        setPrivacySettings(privacyResponse.data.privacySettings);
        setPrivacyDirty(false);
      }

      alert('Profile updated successfully!');
      
      // Navigate to directory to show updated profile
      setTimeout(() => {
        navigate('/directory', { replace: true });
      }, 500);
    } catch (err: any) {
      alert('Error: ' + (err?.response?.data?.message || err?.message || 'Failed to update profile'));
    } finally {
      setSaving(false);
    }
  };

  // Privacy: a private field is hidden from other family members.
  const isPrivate = (field: string) => privacySettings[field]
    ? privacySettings[field] === 'private'
    : (PRIVATE_BY_DEFAULT[field] ?? true);

  const togglePrivate = (field: string, extraFields: string[] = []) => {
    setPrivacySettings(current => {
      const next = { ...current };
      [field, ...extraFields].forEach(key => {
        const currentlyPrivate = current[key] ? current[key] === 'private' : (PRIVATE_BY_DEFAULT[key] ?? true);
        next[key] = currentlyPrivate ? 'family' : 'private';
      });
      return next;
    });
    setPrivacyDirty(true);
  };

  // Eye = shared with family, crossed-out eye = private (hidden from other members).
  const renderPvt = (field: string, title: string, extraFields: string[] = []) => {
    const hidden = isPrivate(field);
    const label = hidden
      ? `${title} is private. Tap to share it with family members.`
      : `${title} is visible to family members. Tap to make it private.`;
    return (
      <button
        type="button"
        className={`vk-privacy${hidden ? ' is-private' : ''}`}
        onClick={() => togglePrivate(field, extraFields)}
        aria-pressed={hidden}
        aria-label={label}
        title={label}
      >
        <span key={hidden ? 'off' : 'on'} className="vk-privacy__icon">{hidden ? <EyeOff size={17} /> : <Eye size={17} />}</span>
      </button>
    );
  };

  const pvtRowStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  };


  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '12px',
    marginBottom: 12,
    borderRadius: 8,
    border: '1px solid var(--line)',
    fontSize: 16,
    background: 'var(--paper)',
    boxSizing: 'border-box',
  };

  const sectionTitleStyle: React.CSSProperties = {
    fontSize: 18,
    fontWeight: 600,
    color: 'var(--ink)',
    marginTop: 20,
    marginBottom: 12,
  };

  const labelStyle: React.CSSProperties = {
    fontSize: 14,
    fontWeight: 500,
    color: 'var(--muted)',
    marginBottom: 8,
    marginTop: 8,
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setImageSrc(reader.result as string);
        setShowCropper(true);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCropComplete = (croppedImage: string) => {
    setForm(prev => ({ ...prev, profilePicture: croppedImage }));
    setShowCropper(false);
    setImageSrc(null);
  };

  const handleCropCancel = () => {
    setShowCropper(false);
    setImageSrc(null);
  };

  const getInitials = (firstName: string, lastName: string) => {
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  };

  return (
    <div style={{ background: 'var(--canvas)', minHeight: '100dvh', paddingBottom: 70 }}>
      <AppHeader title="My Profile" />
      <div role="tablist" aria-label="My profile sections" style={{ display: 'flex', gap: 8, padding: '12px 16px 0', maxWidth: 400, margin: '0 auto' }}>
        {([{ id: 'details', label: 'Details' }, { id: 'family', label: 'Family' }] as const).map(tab => <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)} style={{ flex: 1, padding: '12px 10px', border: activeTab === tab.id ? '1px solid var(--ink)' : '1px solid var(--line)', borderRadius: 10, background: activeTab === tab.id ? 'var(--ink)' : 'var(--paper)', color: activeTab === tab.id ? 'var(--paper)' : 'var(--gray-700)', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>{tab.label}</button>)}
      </div>
      {showCropper && imageSrc && (
        <ImageCropper
          imageSrc={imageSrc}
          onCropComplete={handleCropComplete}
          onCancel={handleCropCancel}
        />
      )}
      <div style={{ padding: '16px', maxWidth: 400, margin: '0 auto' }}>
        {!loading && <AssistantToggle />}
        {loading ? (
          <div style={{ textAlign: 'center', marginTop: 40 }}>Loading...</div>
        ) : activeTab === 'family' ? (
          profileIdentity ? <FamilyRelationshipsPanel profile={profileIdentity} canEdit /> : <div style={{ textAlign: 'center', marginTop: 40 }}>Could not load your profile.</div>
        ) : (
          <form onSubmit={e => { e.preventDefault(); handleSave(); }}>
            <div style={sectionTitleStyle}>Personal Information</div>
            <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.5, marginTop: -4, marginBottom: 12 }}>
              Tap the eye beside a field to choose who sees it: <Eye size={13} style={{ verticalAlign: '-2px' }} /> shared with family, <EyeOff size={13} style={{ verticalAlign: '-2px' }} /> private to you. Everything is saved together.
            </p>
            
            {/* Profile Picture */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 20 }}>
              <div style={{ position: 'relative' }}>
                {form.profilePicture ? (
                  <img
                    src={form.profilePicture}
                    alt="Profile"
                    style={{
                      width: 120,
                      height: 120,
                      borderRadius: '50%',
                      objectFit: 'cover',
                      border: '3px solid var(--ink)',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 120,
                      height: 120,
                      borderRadius: '50%',
                      background: 'var(--ink)',
                      color: 'var(--paper)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 40,
                      fontWeight: 700,
                    }}
                  >
                    {getInitials(form.firstName, form.lastName)}
                  </div>
                )}
                <label
                  htmlFor="profilePictureInput"
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    right: 0,
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    background: 'var(--ink)',
                    color: 'var(--paper)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    border: '3px solid var(--subtle)',
                  }}
                >
                  <Camera size={20} />
                </label>
                <input
                  id="profilePictureInput"
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  style={{ display: 'none' }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 8 }}>
                <span style={{ fontSize: 12, color: 'var(--gray-400)' }}>Click camera icon to upload photo</span>
                {renderPvt('profilePicture', 'Profile photo')}
              </div>
            </div>
            
            <input
              style={inputStyle}
              type="text"
              name="firstName"
              placeholder="First Name *"
              value={form.firstName}
              onChange={handleChange}
              required
            />
            <input
              style={inputStyle}
              type="text"
              name="lastName"
              placeholder="Last Name *"
              value={form.lastName}
              onChange={handleChange}
              required
            />
            <div style={pvtRowStyle}>
              <input
                style={{ ...inputStyle, marginBottom: 0, flex: 1 }}
                type="email"
                name="email"
                placeholder="Email"
                value={form.email}
                onChange={handleChange}
              />
              {renderPvt('email', 'Email')}
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <Select
                name="countryCode"
                aria-label="Country code"
                value={form.countryCode}
                onChange={value => setForm(prev => ({ ...prev, countryCode: value }))}
                options={COUNTRY_CODES}
                displayValue={countryCodeShort}
                style={{ width: '38%', flex: '0 0 38%' }}
              />
              <input
                style={{ ...inputStyle, marginBottom: 0, flex: 1 }}
                type="tel"
                name="phone"
                placeholder="Phone Number *"
                value={form.phone}
                onChange={handleChange}
                required
              />
              {renderPvt('phone', 'Phone number', ['countryCode'])}
            </div>

            <div style={labelStyle}>Gender *</div>
            <Select
              name="gender"
              aria-label="Gender"
              value={form.gender}
              onChange={value => setForm(prev => ({ ...prev, gender: value } as EditForm))}
              options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]}
              placeholder="Select gender"
              required
              style={{ marginBottom: 12 }}
            />

            <div style={labelStyle}>House *</div>
            <Select
              name="house"
              aria-label="House"
              value={form.house}
              onChange={value => setForm(prev => ({ ...prev, house: value } as EditForm))}
              options={['Kadannamanna', 'Mankada', 'Ayiranazhi', 'Aripra'].map(house => ({ value: house, label: house }))}
              placeholder="Select house"
              required
              style={{ marginBottom: 12 }}
            />

            <div style={{ ...pvtRowStyle, alignItems: 'flex-start' }}>
              <textarea
                style={{ ...inputStyle, marginBottom: 0, minHeight: 80, fontFamily: 'inherit', flex: 1 }}
                name="address"
                placeholder="Address"
                value={form.address}
                onChange={handleChange as any}
              />
              {renderPvt('address', 'Address')}
            </div>

            <div style={pvtRowStyle}>
              <input
                style={{ ...inputStyle, marginBottom: 0, flex: 1 }}
                type="text"
                name="occupation"
                placeholder="Profession"
                value={form.occupation}
                onChange={handleChange}
              />
              {renderPvt('occupation', 'Profession')}
            </div>

            <div style={labelStyle}>Social Media Links</div>
            <div style={pvtRowStyle}>
              <input
                style={{ ...inputStyle, marginBottom: 0, flex: 1 }}
                type="url"
                name="linkedin"
                placeholder="LinkedIn Profile URL (optional)"
                value={form.linkedin}
                onChange={handleChange}
              />
              {renderPvt('linkedin', 'LinkedIn')}
            </div>
            <div style={pvtRowStyle}>
              <input
                style={{ ...inputStyle, marginBottom: 0, flex: 1 }}
                type="url"
                name="instagram"
                placeholder="Instagram Profile URL (optional)"
                value={form.instagram}
                onChange={handleChange}
              />
              {renderPvt('instagram', 'Instagram')}
            </div>
            <div style={pvtRowStyle}>
              <input
                style={{ ...inputStyle, marginBottom: 0, flex: 1 }}
                type="url"
                name="facebook"
                placeholder="Facebook Profile URL (optional)"
                value={form.facebook}
                onChange={handleChange}
              />
              {renderPvt('facebook', 'Facebook')}
            </div>

            {privacyDirty && (
              <p style={{ color: 'var(--warning)', fontSize: 13, marginTop: 12 }}>You have unsaved privacy changes. Press Save Changes to apply them.</p>
            )}

            <button
              style={{
                width: '100%',
                padding: '16px',
                background: 'var(--ink)',
                color: 'var(--paper)',
                border: 'none',
                borderRadius: 12,
                fontWeight: 600,
                fontSize: 16,
                cursor: saving ? 'not-allowed' : 'pointer',
                opacity: saving ? 0.6 : 1,
                marginTop: 24,
              }}
              type="submit"
              disabled={saving}
              onClick={(e) => {
                e.preventDefault();
                handleSave();
              }}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>

            <button
              style={{
                width: '100%',
                padding: '16px',
                background: 'var(--paper)',
                color: 'var(--ink)',
                border: '1px solid var(--line)',
                borderRadius: 12,
                fontWeight: 600,
                fontSize: 16,
                cursor: 'pointer',
                marginTop: 12,
              }}
              type="button"
              onClick={() => navigate('/change-password')}
            >
              Change Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default EditProfileScreen;
