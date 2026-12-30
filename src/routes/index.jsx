import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";
import MarketingNav from "@/components/marketing/MarketingNav";
import Hero from "@/components/marketing/Hero";
import ModulesSection from "@/components/marketing/ModulesSection";
import ChannelsSection from "@/components/marketing/ChannelsSection";
import SegmentsSection from "@/components/marketing/SegmentsSection";
import PortalStrip from "@/components/marketing/PortalStrip";
import PlansSection from "@/components/marketing/PlansSection";
import QuestionsSection from "@/components/marketing/QuestionsSection";
import MarketingFooter from "@/components/marketing/MarketingFooter";
import { ArrowRight } from "lucide-react";

export const Route = createFileRoute("/")({
  component: LandingPage,
  head: () => ({
    meta: [
      { title: "MesaOS | Gestão completa para restaurantes" },
      { name: "description", content: "PDV, mesas, pedidos, cozinha, estoque, delivery, equipe e gestão SaaS em uma plataforma para restaurantes." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://mesasos.com.br/" },
      { property: "og:title", content: "MesaOS | Gestão completa para restaurantes" },
      { property: "og:description", content: "Organize a operação do restaurante em um só sistema: do salão ao delivery, com gestão por estabelecimento." },
    ],
    links: [{ rel: "canonical", href: "https://mesasos.com.br/" }],
  }),
});

function LandingPage() {
  const navigate = useNavigate();
  const { data } = useAuth();
  const user = data?.user;

  useEffect(() => {
    if (user) {
      navigate({ to: "/painel", replace: true });
    }
  }, [user, navigate]);

  if (user) return null;

  return (
    <div className="min-h-screen bg-background">
      <MarketingNav />
      <main>
        <Hero />
        <PortalStrip />
        <ModulesSection />
        <ChannelsSection />
        <SegmentsSection />
        <PlansSection />
        <QuestionsSection />
        <section className="border-t border-border/70">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-6 px-5 py-20 text-center">
            <h2 className="max-w-2xl text-3xl leading-tight md:text-[2.6rem]">
              Comece pelo salão. Depois abra o delivery.
            </h2>
            <p className="max-w-md text-[15px] leading-relaxed text-muted-foreground">
              Crie sua conta, cadastre o primeiro produto e imprima o QR Code da primeira mesa hoje.
            </p>
            <Link
              to="/login"
              className="group inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-medium text-primary-foreground transition-transform hover:-translate-y-0.5"
            >
              Ir para o sistema
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </div>
  );
}
