'use client';

import Image from 'next/image';
import { useSyncExternalStore } from 'react';
import '../shared.css';
import './share.css';

function subscribeToStorage(onChange: () => void) {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
}

export default function SharePage() {
  const storedFriends = useSyncExternalStore(
    subscribeToStorage,
    () => localStorage.getItem('printiFriends'),
    () => null,
  );
  const printiFriends: string[] = JSON.parse(storedFriends || '[]');

  return (
    <>
      <header>
        <div id="logocontainer">
          <h1>
            <Image src="/printi_logo_transparent.svg" width={100} height={34} alt="printi" title="printi" />
          </h1>
        </div>
      </header>

      <main id="receiptstack">
        <div className="printi-friends-container">
          <h2 className="page-title">Your Printi Friends</h2>
          <div id="printi-friends-content">
            <ul className="printi-friends-list">
              {printiFriends.map((friendName, index) => (
                <li key={index} className="printi-friend-item">
                  <div className="printi-friend-name">{friendName}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </>
  );
}
