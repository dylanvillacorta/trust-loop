import React from 'react';

export interface ScreenLayoutProps {
  title: string;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
  footerLeft?: React.ReactNode;
  footerCenter?: React.ReactNode;
  footerRight?: React.ReactNode;
  hideFooter?: boolean;
  bodyClassName?: string;
  children: React.ReactNode;
}

export function ScreenLayout({
  title,
  headerLeft,
  headerRight,
  footerLeft,
  footerCenter,
  footerRight,
  hideFooter = false,
  bodyClassName = '',
  children,
}: ScreenLayoutProps): React.ReactElement {
  return (
    <div className="screen-shell">
      <header className="screen-header">
        <div className="screen-header-left">{headerLeft}</div>
        <h1 className="screen-header-title">{title}</h1>
        <div className="screen-header-right">{headerRight}</div>
      </header>
      <main className={`screen-body${bodyClassName ? ` ${bodyClassName}` : ''}`}>
        {children}
      </main>
      {!hideFooter && (
        <footer className="screen-footer">
          <div className="screen-footer-left">{footerLeft}</div>
          <div className="screen-footer-center">{footerCenter}</div>
          <div className="screen-footer-right">{footerRight}</div>
        </footer>
      )}
    </div>
  );
}
