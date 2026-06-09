"use client";

import React from 'react';

/**
 * Skip to main content link for keyboard navigation
 * 
 * Allows keyboard users to skip repetitive navigation and jump directly to main content.
 * Hidden by default, visible on focus.
 */
export function SkipToContent() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-sky-600 focus:text-white focus:rounded-lg focus:shadow-lg"
    >
      Skip to main content
    </a>
  );
}
