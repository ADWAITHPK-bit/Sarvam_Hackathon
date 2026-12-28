import type { Metadata } from 'next';
import styles from './demo.module.css';

export const metadata: Metadata = {
  title: 'BaatCheet · Watch the one-minute demo',
  description: 'See real BaatCheet footage: record, review, share and keep the family conversation going.'
};

export default function DemoPage() {
  return <main className={styles.page}>
    <header className={styles.header}>
      <a className={styles.brand} href="/" aria-label="BaatCheet home"><span className={styles.mark} aria-hidden="true"><i/><i/><i/></span>BaatCheet<span>.</span></a>
      <a className={styles.appLink} href="/">Open the app</a>
    </header>
    <section className={styles.content}>
      <p className={styles.eyebrow}>MEET BAATCHEET · 60 SECONDS</p>
      <h1>A little closer.<br/>In every language.</h1>
      <p className={styles.description}>Record a little of your day. Check the meaning. Keep the conversation going.</p>
      <div className={styles.player}>
        <video controls playsInline preload="metadata" poster="/demo/poster.jpg" aria-label="BaatCheet one-minute product demonstration">
          <source src="/demo/baatcheet-demo.mp4" type="video/mp4"/>
          Your browser cannot play this video. <a href="/demo/baatcheet-demo.mp4">Download the MP4.</a>
        </video>
      </div>
      <div className={styles.below}><p>Real app footage · Sample account · Original music · No narration</p><a href="/demo/baatcheet-demo.mp4" download="BaatCheet-Demo-60s.mp4">Download MP4</a></div>
    </section>
    <footer className={styles.footer}>Family, in every language.</footer>
  </main>;
}
