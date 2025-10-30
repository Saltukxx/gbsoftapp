import React from 'react';

const baseProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6
};

const ICONS = {
  welcome: (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M3 18h18" />
      <path d="M6 14a6 6 0 0 1 12 0" />
      <path d="M12 6v2" />
      <path d="m4.22 10.22 1.42 1.42" />
      <path d="m19.78 10.22-1.42 1.42" />
      <path d="M2 18h2" />
      <path d="M20 18h2" />
      <path d="M8 6.5 9.5 5" />
      <path d="M16 6.5 14.5 5" />
    </svg>
  ),
  onboarding: (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
      <path d="M9 10h6" />
      <path d="M9 14h4" />
      <path d="m7 7 1.5 1.5L10 7" />
    </svg>
  ),
  dashboard: (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M3 13h8V3H3z" />
      <path d="M13 21h8v-8h-8z" />
      <path d="M13 3h8" />
      <path d="M13 7h8" />
      <path d="M13 11h8" />
      <path d="M3 17h8" />
      <path d="M3 21h8" />
    </svg>
  ),
  planner: (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M3 5h18" />
      <path d="M7 3v4" />
      <path d="M17 3v4" />
      <rect x="3" y="7" width="18" height="14" rx="2" />
      <path d="M8 13h4" />
      <path d="M8 17h8" />
    </svg>
  ),
  fleet: (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M3 16.5V9l3-6h12l3 6v7.5" />
      <path d="M16 16.5H8" />
      <path d="M7 20a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z" />
      <path d="M20 20a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z" />
    </svg>
  ),
  personnel: (props = {}) => (
    <svg {...baseProps} {...props}>
      <circle cx="8" cy="8" r="4" />
      <circle cx="17" cy="11" r="3" />
      <path d="M2 21v-2a6 6 0 0 1 6-6h0" />
      <path d="M13 21v-1a4 4 0 0 1 4-4h2" />
    </svg>
  ),
  'vehicle-issues': (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M4 17h16" />
      <path d="M9 9h6l3 4H6l3-4Z" />
      <path d="M10 13v4" />
      <path d="M14 13v4" />
      <circle cx="8" cy="19" r="1" />
      <circle cx="16" cy="19" r="1" />
    </svg>
  ),
  'neighborhood-ratings': (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="m3 5 4-2 4 2 4-2 4 2v14l-4 2-4-2-4 2-4-2Z" />
      <path d="M7 5v14" />
      <path d="M12 3v14" />
      <path d="M17 5v14" />
      <path d="M7 12h10" />
    </svg>
  ),
  'satellite-processing': (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M16.5 2.5 13 6l3 3 3.5-3.5-3-3Z" />
      <path d="m8 9 7 7" />
      <path d="m11 12-5.5 5.5L8 20l5.5-5.5" />
      <path d="M3 11h4v4H3z" />
      <path d="M16 6h5" />
      <path d="M18.5 3.5v5" />
    </svg>
  ),
  'operations-reports': (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M3 3h7v7H3z" />
      <path d="M14 3h7v7h-7z" />
      <path d="M3 14h7v7H3z" />
      <path d="M17.5 13A3.5 3.5 0 1 0 21 16.5 3.5 3.5 0 0 0 17.5 13Z" />
      <path d="M19.75 18.25 22 20.5" />
    </svg>
  ),
  'region-config': (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="m4 6 4-2 4 2 4-2 4 2v12l-4 2-4-2-4 2-4-2z" />
      <path d="M12 8v13" />
      <path d="M8 6v13" />
      <path d="M16 4v13" />
    </svg>
  ),
  'add-worker': (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5Z" />
      <path d="M3 22v-1a7 7 0 0 1 7-7" />
      <path d="M16 16v6" />
      <path d="M13 19h6" />
    </svg>
  ),
  'user-admin': (props = {}) => (
    <svg {...baseProps} {...props}>
      <circle cx="12" cy="7" r="4" />
      <path d="M5.5 21a6.5 6.5 0 0 1 13 0" />
      <path d="M18 11l2 2" />
      <path d="M18 7h2" />
      <path d="M18 3l2 2" />
    </svg>
  ),
  'report-issue': (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M12 2 2 7l10 5 10-5-10-5Z" />
      <path d="m2 17 10 5 10-5" />
      <path d="m2 12 10 5 10-5" />
    </svg>
  ),
  'voice-inbox': (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 1 0 6 0V6a3 3 0 0 0-3-3Z" />
      <path d="M5 11v1a7 7 0 0 0 14 0v-1" />
      <path d="M12 19v3" />
      <path d="M8 22h8" />
    </svg>
  ),
  'voice-command-center': (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M5 20h14l2-4-2-4H5l-2 4 2 4Z" />
      <path d="M9 4h6" />
      <path d="M12 4v6" />
      <rect x="9" y="10" width="6" height="6" rx="2" />
      <path d="M8 14H4" />
      <path d="M20 14h-4" />
    </svg>
  ),
  'mayor-briefing': (props = {}) => (
    <svg {...baseProps} {...props}>
      <path d="M4 21h16" />
      <path d="M12 3 6 7v6l6 4 6-4V7l-6-4Z" />
      <path d="M12 11v10" />
      <path d="M9 14h6" />
    </svg>
  )
};

export function FeatureIcon({ name, className = 'h-4 w-4' }) {
  const Icon = ICONS[name];
  if (!Icon) {
    return null;
  }
  return Icon({ className });
}

export function getFeatureIcon(name) {
  return ICONS[name];
}

export const featureIconNames = Object.keys(ICONS);
