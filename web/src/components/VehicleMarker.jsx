// web/src/components/VehicleMarker.jsx
// Animated vehicle marker component for map display

import { motion } from 'framer-motion';
import { OverlayView } from '@react-google-maps/api';

const VEHICLE_ICON_SVG = `
<svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="16" cy="16" r="14" fill="currentColor" opacity="0.2"/>
  <circle cx="16" cy="16" r="10" fill="currentColor"/>
  <path d="M16 8 L20 16 L16 20 L12 16 Z" fill="white"/>
</svg>
`;

export default function VehicleMarker({ 
  position, 
  vehicle, 
  heading = 0, 
  onClick,
  cleaning = false,
  active = false 
}) {
  if (!position || !position.lat || !position.lng) {
    return null;
  }

  const color = cleaning 
    ? '#10b981' // green when cleaning
    : active 
      ? '#3b82f6' // blue when active
      : '#6b7280'; // gray when idle

  const content = (
    <motion.div
      initial={{ scale: 0, opacity: 0 }}
      animate={{ 
        scale: 1, 
        opacity: 1,
        rotate: heading || 0
      }}
      exit={{ scale: 0, opacity: 0 }}
      transition={{
        type: 'spring',
        stiffness: 300,
        damping: 20,
        rotate: {
          type: 'tween',
          duration: 0.5,
          ease: 'easeInOut'
        }
      }}
      onClick={onClick}
      style={{
        cursor: 'pointer',
        transformOrigin: 'center',
        position: 'relative',
        width: 32,
        height: 32
      }}
    >
      {/* Outer pulse effect */}
      {cleaning && (
        <motion.div
          animate={{
            scale: [1, 1.8, 1],
            opacity: [0.6, 0, 0.6]
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: 'easeInOut'
          }}
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            backgroundColor: color,
            zIndex: 0
          }}
        />
      )}

      {/* Vehicle icon */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          color,
          zIndex: 1
        }}
        dangerouslySetInnerHTML={{ __html: VEHICLE_ICON_SVG }}
      />

      {/* Vehicle plate label */}
      {vehicle?.plate && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: '50%',
            transform: `translateX(-50%) rotate(${-(heading || 0)}deg)`,
            marginTop: 4,
            padding: '2px 6px',
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            color: 'white',
            fontSize: 10,
            fontWeight: 600,
            borderRadius: 4,
            whiteSpace: 'nowrap',
            pointerEvents: 'none'
          }}
        >
          {vehicle.plate}
        </div>
      )}

      {/* Cleaning indicator */}
      {cleaning && (
        <motion.div
          animate={{
            scale: [1, 1.2, 1]
          }}
          transition={{
            duration: 1,
            repeat: Infinity,
            ease: 'easeInOut'
          }}
          style={{
            position: 'absolute',
            top: -4,
            right: -4,
            width: 12,
            height: 12,
            borderRadius: '50%',
            backgroundColor: '#10b981',
            border: '2px solid white',
            boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
            zIndex: 2
          }}
        />
      )}
    </motion.div>
  );

  return (
    <OverlayView
      position={{ lat: position.lat, lng: position.lng }}
      mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
    >
      {content}
    </OverlayView>
  );
}

