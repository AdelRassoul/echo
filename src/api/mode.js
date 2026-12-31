/* Two ways to work. "private": nothing the writer types leaves the computer. "web": the assistant may
   be asked, and each request goes out only when its button is pressed. A phone cannot hold the models
   itself, so there it is always "web". */
import { useSyncExternalStore } from 'react';
import { isPhone } from '../phone/client';
import { getSettings, updateSettings } from './local';
import { readSession } from './session';

const listeners = new Set();
export const isPrivate = () => !isPhone && getSettings(readSession()?.username).mode === 'private';
export const setMode = (mode) => { updateSettings(readSession()?.username, { mode }); listeners.forEach(cb => cb()); };
export const usePrivate = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, isPrivate, isPrivate);
