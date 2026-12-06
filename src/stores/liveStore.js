import { create } from 'zustand';

// Live updates: `messagesVersion` goes up every time the server says one of the
// signed-in user's booking / deposit / payment messages changed. Views that show
// messages or badges list it in their effect dependencies to reload right away.
const useLiveStore = create((set) => ({
  messagesVersion: 0,
  bumpMessages: () => set((s) => ({ messagesVersion: s.messagesVersion + 1 })),
  // A chat message was sent to one of this user's chats (open or not)
  chatVersion: 0,
  bumpChat: () => set((s) => ({ chatVersion: s.chatVersion + 1 })),
  // The trade pro's wallet balance changed (money cleared at Stripe)
  walletVersion: 0,
  bumpWallet: () => set((s) => ({ walletVersion: s.walletVersion + 1 })),
}));

export default useLiveStore;
