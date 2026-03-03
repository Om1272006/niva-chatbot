import { Link } from "react-router-dom";
import { StarField } from "@/components/StarField";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";

const Terms = () => {
  return (
    <div className="relative min-h-screen bg-background">
      <StarField />

      <div className="relative z-10 mx-auto max-w-3xl px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <Link
            to="/auth"
            className="mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft size={16} /> Back to Login
          </Link>

          <div className="glass-panel rounded-2xl p-8">
            <h1 className="text-2xl font-bold text-gradient-primary mb-6">Terms & Conditions</h1>
            <p className="text-xs text-muted-foreground mb-6">Last updated: March 3, 2026</p>

            <div className="space-y-6 text-sm leading-relaxed text-secondary-foreground">
              <section>
                <h2 className="mb-2 text-base font-semibold text-foreground">1. Acceptance of Terms</h2>
                <p>
                  By creating an account or using the Niva AI platform, you agree to be bound by these Terms &
                  Conditions. If you do not agree, please do not use our services.
                </p>
              </section>

              <section>
                <h2 className="mb-2 text-base font-semibold text-foreground">2. Data Collection & Usage</h2>
                <p>
                  Niva AI collects and processes user interaction data, including but not limited to: prompts
                  submitted, model preferences, response selections, copy actions, time spent on responses, and
                  general usage patterns.
                </p>
                <p className="mt-2">
                  <strong className="text-foreground">This data will be used to train and improve the Niva AI
                  system.</strong> By using our platform, you explicitly consent to the collection, storage, and
                  processing of your interaction data for the purpose of AI model training and enhancement.
                </p>
              </section>

              <section>
                <h2 className="mb-2 text-base font-semibold text-foreground">3. What Data We Collect</h2>
                <ul className="list-disc space-y-1 pl-5">
                  <li>Text prompts and queries you submit to the system</li>
                  <li>Your preferences when selecting between AI model responses</li>
                  <li>Interaction patterns (clicks, copies, time spent reading responses)</li>
                  <li>Session and device information for analytics purposes</li>
                  <li>Account information (name, email) for authentication</li>
                </ul>
              </section>

              <section>
                <h2 className="mb-2 text-base font-semibold text-foreground">4. How Data Is Used for AI Training</h2>
                <p>
                  Your interaction data helps us understand which AI responses are most helpful, accurate, and
                  preferred by users. This behavioral data is aggregated and used to:
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>Fine-tune and train the proprietary Niva AI model</li>
                  <li>Improve response quality and relevance across all models</li>
                  <li>Develop better ranking and recommendation algorithms</li>
                  <li>Enhance the overall user experience</li>
                </ul>
              </section>

              <section>
                <h2 className="mb-2 text-base font-semibold text-foreground">5. Data Privacy & Security</h2>
                <p>
                  We take data security seriously. All data is encrypted in transit and at rest. We do not sell
                  your personal data to third parties. Training data may be anonymized before being used in model
                  development.
                </p>
              </section>

              <section>
                <h2 className="mb-2 text-base font-semibold text-foreground">6. Your Rights</h2>
                <p>You have the right to:</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>Request access to your collected data</li>
                  <li>Request deletion of your data (subject to legal obligations)</li>
                  <li>Withdraw consent by deleting your account</li>
                  <li>Contact us with questions about data usage</li>
                </ul>
              </section>

              <section>
                <h2 className="mb-2 text-base font-semibold text-foreground">7. Multi-Model Responses</h2>
                <p>
                  Niva AI sends your prompts to multiple AI models simultaneously. By using the service, you
                  acknowledge that your queries may be processed by third-party AI providers including OpenAI,
                  Google, and others. Each provider's own terms of service and privacy policies also apply.
                </p>
              </section>

              <section>
                <h2 className="mb-2 text-base font-semibold text-foreground">8. Modifications</h2>
                <p>
                  We reserve the right to modify these terms at any time. Continued use of the platform after
                  changes constitutes acceptance of the updated terms. We will notify users of significant changes
                  via email or in-app notification.
                </p>
              </section>

              <section>
                <h2 className="mb-2 text-base font-semibold text-foreground">9. Contact</h2>
                <p>
                  For questions regarding these terms or your data, please contact us at{" "}
                  <span className="text-primary">support@niva-ai.com</span>.
                </p>
              </section>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default Terms;
