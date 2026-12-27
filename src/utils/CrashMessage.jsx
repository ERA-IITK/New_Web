import React from 'react';

/** If a page breaks while it is being shown, people see this and not an empty screen. */
export default class CrashMessage extends React.Component {
  state = { broken: false };

  static getDerivedStateFromError() { return { broken: true }; }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main role="alert" style={{ maxWidth: 560, margin: '0 auto', padding: '18vh 24px', display: 'grid', gap: 18, justifyItems: 'start' }}>
        <h1 style={{ fontSize: 32, lineHeight: 1.2 }}>This page ran into a problem</h1>
        <p>Reload it to try again. If it keeps happening, email <a href="mailto:era@iitk.ac.in" style={{ textDecoration: 'underline' }}>era@iitk.ac.in</a> and tell us what you were doing.</p>
        <button type="button" onClick={() => location.reload()} style={{ padding: '12px 22px', border: 0, background: '#6194fb', color: '#111', fontWeight: 600, cursor: 'pointer' }}>Reload the page</button>
      </main>
    );
  }
}
