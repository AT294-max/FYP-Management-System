import { LandingNav } from "@/components/landing/nav";
import { Hero } from "@/components/landing/hero";
import { Features } from "@/components/landing/features";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Faq } from "@/components/landing/faq";
import { Footer } from "@/components/landing/footer";
import { FaqAssistant } from "@/components/faq-assistant";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-paper">
      <LandingNav />
      <main>
        <Hero />
        <Features />
        <HowItWorks />
        <Faq />
      </main>
      <Footer />
      <FaqAssistant />
    </div>
  );
}
