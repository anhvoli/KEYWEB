import { Plus } from 'lucide-react'
import { questions } from '../../data/faq'
import styles from './FaqSection.module.css'

export function FaqSection() {
  return (
    <section className={`section ${styles.section}`} id="hoi-dap" aria-labelledby="faq-heading">
      <div className={`container ${styles.inner}`}>
        <div className="section-heading"><h2 id="faq-heading">Câu hỏi thường gặp</h2></div>
        <div className={styles.list}>
          {questions.map(({ question, answer }) => (
            <details key={question} name="shopweb-faq">
              <summary>{question}<Plus size={20} aria-hidden="true" /></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
