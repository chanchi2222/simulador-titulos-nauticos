/**
 * tests/setup.js
 * Configuración global para tests con Vitest
 */

import { vi } from 'vitest';

// Mock de localStorage
const localStore = new Map();
const localStorageMock = {
  getItem: vi.fn((key) => localStore.get(String(key)) ?? null),
  setItem: vi.fn((key, value) => localStore.set(String(key), String(value))),
  removeItem: vi.fn((key) => localStore.delete(String(key))),
  clear: vi.fn(() => localStore.clear()),
};
global.localStorage = localStorageMock;

// Mock de sessionStorage
const sessionStore = new Map();
const sessionStorageMock = {
  getItem: vi.fn((key) => sessionStore.get(String(key)) ?? null),
  setItem: vi.fn((key, value) => sessionStore.set(String(key), String(value))),
  removeItem: vi.fn((key) => sessionStore.delete(String(key))),
  clear: vi.fn(() => sessionStore.clear()),
};
global.sessionStorage = sessionStorageMock;

// Mock de matchMedia (para tests de tema)
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock de navigator.onLine
Object.defineProperty(navigator, 'onLine', {
  writable: true,
  value: true,
});

// Reset de mocks antes de cada test
beforeEach(() => {
  localStore.clear();
  sessionStore.clear();
  localStorageMock.getItem.mockClear();
  localStorageMock.setItem.mockClear();
  localStorageMock.removeItem.mockClear();
  localStorageMock.clear.mockClear();
});
