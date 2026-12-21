import { useEffect, useState } from 'react';

type OnlineStatus = {
  isOnline: boolean;
};

export function useOnlineStatus(): OnlineStatus {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const handleChange = () => setIsOnline(navigator.onLine);

    window.addEventListener('online', handleChange);
    window.addEventListener('offline', handleChange);

    return () => {
      window.removeEventListener('online', handleChange);
      window.removeEventListener('offline', handleChange);
    };
  }, []);

  const onlineStatus: OnlineStatus = { isOnline };

  return onlineStatus;
}
