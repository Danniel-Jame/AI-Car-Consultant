import { motion } from 'framer-motion';

/** Word-by-word entrance used by the editorial reference headings. */
export function RevealText({ text }: { text: string }) {
  const words = text.split(' ');
  return (
    <motion.span initial="hidden" whileInView="shown" viewport={{ once: true, amount: 0.5 }} transition={{ staggerChildren: 0.045 }}>
      {words.map((word, i) => <motion.span
        key={`${i}-${word}`}
        style={{ display: 'inline-block' }}
        variants={{ hidden: { opacity: 0, y: 14 }, shown: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } } }}
      >{word}{i < words.length - 1 ? '\u00a0' : ''}</motion.span>)}
    </motion.span>
  );
}
