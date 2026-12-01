import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, getUserInfo, isAuthenticated, SubscriptionResponse } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ArrowLeft, Check, Crown, Loader2, Sparkles, Zap, CreditCard } from "lucide-react";
import { toast } from "sonner";

const PLANS = [
    {
        id: 1,
        name: "Pro Plan",
        badge: "POPULAR",
        description: "For builders shipping multiple production apps.",
        features: [
            "Up to 10 active projects",
            "50 live preview deployments",
            "1,000,000 AI tokens per day",
            "Priority build queue",
        ],
        icon: Zap,
    },
    {
        id: 2,
        name: "Max Plan",
        badge: "UNLIMITED AI",
        description: "Maximum scale and unrestricted AI generation.",
        features: [
            "Up to 50 active projects",
            "500 live preview deployments",
            "10,000,000 AI tokens per day",
            "Unlimited AI mode enabled",
        ],
        icon: Crown,
    },
];

export function Profile() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const userInfo = getUserInfo();

    const [subscription, setSubscription] = useState<SubscriptionResponse | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadingPlanId, setLoadingPlanId] = useState<number | null>(null);
    const [isOpeningPortal, setIsOpeningPortal] = useState(false);

    const fetchSubscription = async () => {
        try {
            const data = await api.getMySubscription();
            setSubscription(data);
        } catch (err) {
            console.error("Failed to fetch subscription:", err);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (!isAuthenticated()) {
            navigate("/login");
            return;
        }

        const checkoutStatus = searchParams.get("checkout");
        if (checkoutStatus === "success") {
            toast.success("Subscription upgraded successfully!");
            setSearchParams({}, { replace: true });
        } else if (checkoutStatus === "cancel") {
            toast.error("Payment failed and unable to upgrade");
            setSearchParams({}, { replace: true });
        }

        fetchSubscription();
    }, []);

    const handleUpgrade = async (planId: number) => {
        setLoadingPlanId(planId);
        try {
            const res: any = await api.createCheckoutSession(planId);
            const redirectUrl = res.checkoutUrl || res.url;
            if (!redirectUrl) throw new Error("Missing checkout URL");
            window.location.href = redirectUrl;
        } catch (err) {
            toast.error("Payment failed and unable to upgrade");
            setLoadingPlanId(null);
        }
    };

    const handleManageBilling = async () => {
        setIsOpeningPortal(true);
        try {
            const res: any = await api.openCustomerPortal();
            const redirectUrl = res.portalUrl || res.url;
            if (!redirectUrl) throw new Error("Missing portal URL");
            window.location.href = redirectUrl;
        } catch (err) {
            toast.error("Unable to open billing portal");
            setIsOpeningPortal(false);
        }
    };

    const activePlan = subscription?.plan;
    const isPaidActive =
        !!activePlan &&
        (subscription?.status === "ACTIVE" || subscription?.status === "TRIALING");
    const currentTierLabel = isPaidActive ? activePlan.name : "Free Tier";

    return (
        <div className="min-h-screen bg-background text-foreground">
            {/* Top Bar */}
            <header className="border-b border-border/50 px-6 py-4 flex items-center justify-between">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate("/projects")}
                    className="gap-2 text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Back to Projects
                </Button>
                <span className="text-sm font-semibold tracking-tight">Account & Billing</span>
                <div className="w-28" />
            </header>

            <main className="max-w-4xl mx-auto px-6 py-10 space-y-8">
                {/* User Profile Card */}
                <section className="rounded-xl border border-border/60 bg-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <Avatar className="h-14 w-14 border border-primary/30">
                            <AvatarFallback className="text-lg font-bold bg-primary/10 text-primary">
                                {userInfo?.name ? userInfo.name.charAt(0).toUpperCase() : "U"}
                            </AvatarFallback>
                        </Avatar>
                        <div>
                            <div className="flex items-center gap-2.5">
                                <h1 className="text-xl font-semibold">{userInfo?.name || "User"}</h1>
                                {isLoading ? (
                                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                    Loading...
                  </span>
                                ) : (
                                    <span
                                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                                            isPaidActive
                                                ? "bg-primary/15 text-primary border border-primary/30"
                                                : "bg-muted text-muted-foreground"
                                        }`}
                                    >
                    {isPaidActive && <Sparkles className="w-3 h-3" />}
                                        {currentTierLabel}
                  </span>
                                )}
                            </div>
                            <p className="text-sm text-muted-foreground mt-0.5">
                                {userInfo?.username || ""}
                            </p>
                            {isPaidActive && subscription?.currentPeriodEnd && (
                                <p className="text-xs text-muted-foreground mt-1">
                                    Renews on{" "}
                                    {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
                                </p>
                            )}
                        </div>
                    </div>

                    {isPaidActive && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleManageBilling}
                            disabled={isOpeningPortal}
                            className="gap-2"
                        >
                            {isOpeningPortal ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <CreditCard className="w-4 h-4" />
                            )}
                            Manage Billing
                        </Button>
                    )}
                </section>

                {/* Plan Cards */}
                <section className="space-y-4">
                    <div>
                        <h2 className="text-lg font-semibold">Upgrade your workspace</h2>
                        <p className="text-sm text-muted-foreground">
                            Pricing is displayed at Stripe checkout. Your plan updates automatically upon payment.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {PLANS.map((plan) => {
                            const Icon = plan.icon;
                            const isCurrentPlan =
                                isPaidActive &&
                                (activePlan?.id === plan.id ||
                                    activePlan?.name?.toLowerCase() === plan.name.toLowerCase());

                            return (
                                <div
                                    key={plan.id}
                                    className={`rounded-xl border p-6 flex flex-col justify-between transition-all ${
                                        isCurrentPlan
                                            ? "border-primary bg-primary/5"
                                            : "border-border/60 bg-card hover:border-border"
                                    }`}
                                >
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <div className="p-2 rounded-lg bg-primary/10 text-primary">
                                                    <Icon className="w-5 h-5" />
                                                </div>
                                                <h3 className="text-lg font-semibold">{plan.name}</h3>
                                            </div>
                                            <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded bg-muted text-muted-foreground">
                        {isCurrentPlan ? "CURRENT PLAN" : plan.badge}
                      </span>
                                        </div>

                                        <p className="text-sm text-muted-foreground">{plan.description}</p>

                                        <ul className="space-y-2.5 pt-2">
                                            {plan.features.map((feature) => (
                                                <li key={feature} className="flex items-center gap-2 text-sm">
                                                    <Check className="w-4 h-4 text-primary shrink-0" />
                                                    <span>{feature}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>

                                    <div className="pt-6 mt-6 border-t border-border/50">
                                        <Button
                                            className="w-full"
                                            variant={isCurrentPlan ? "outline" : "default"}
                                            disabled={isCurrentPlan || loadingPlanId !== null}
                                            onClick={() => handleUpgrade(plan.id)}
                                        >
                                            {loadingPlanId === plan.id ? (
                                                <>
                                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                                    Redirecting to Checkout...
                                                </>
                                            ) : isCurrentPlan ? (
                                                "Active Plan"
                                            ) : (
                                                `Upgrade to ${plan.name}`
                                            )}
                                        </Button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>
            </main>
        </div>
    );
}