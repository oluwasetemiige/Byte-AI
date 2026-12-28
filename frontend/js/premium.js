
document.addEventListener("DOMContentLoaded", () => {
    const upgradeButton = document.getElementById("paystack-upgrade-btn");

    // Subscription is not active yet.
    // Paystack integration will be connected later.
    if (upgradeButton) {
        upgradeButton.addEventListener("click", () => {
            alert(
                "BYTE Premium is coming soon!\n\n" +
                "Subscriptions will be processed securely through Paystack."
            );
        });
    }

    // Smooth scrolling to pricing section
    document.querySelectorAll('a[href="#pricing"]').forEach(link => {
        link.addEventListener("click", event => {
            const pricing = document.getElementById("pricing");

            if (pricing) {
                event.preventDefault();
                pricing.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }
        });
    });
});
