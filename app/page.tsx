import type { Metadata } from 'next';
import Navbar from '@/components/landing/Navbar';
import Hero from '@/components/landing/Hero';
import WorkspaceShowcase from '@/components/landing/WorkspaceShowcase';
import EcosystemFlow from '@/components/landing/EcosystemFlow';
import PricingSection from '@/components/landing/PricingSection';
import FAQ from '@/components/landing/FAQ';
import FinalCTA from '@/components/landing/FinalCTA';
import Footer from '@/components/landing/Footer';

export const metadata: Metadata = {
  title: 'Olerai Ranchly — Connected Platform for Farmers, Veterinarians & Agro-Vets',
  description:
    'Manage livestock herd records and milk yields, publish and book veterinary visits, and run an online agro-vet storefront with POS — three connected workspaces in one account.',
};

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-[#F7F6F1] text-zinc-950 font-sans selection:bg-[#E49B0F] selection:text-zinc-950">
      <Navbar />
      <main>
        <Hero />
        <WorkspaceShowcase />
        <EcosystemFlow />
        <PricingSection />
        <FAQ />
        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
