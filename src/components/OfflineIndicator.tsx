import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 flex items-center gap-2.5 rounded-xl bg-[#111D17] px-4 py-2.5 text-xs font-medium text-white shadow-lg">
      <WifiOff className="h-4 w-4 text-amber-300 shrink-0" />
      <span>Offline Mode — Changes will sync once connection returns.</span>
    </div>
  );
};
