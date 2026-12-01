import { trackEvent } from "./analytics.js";

// Separate contact form initialization
export function initContactForm() {
  // Contact form handler
  const contactForm = document.querySelector("#contact-form");
  const contactMsg = document.querySelector("#contact-submit-message");

  if (contactForm) {
    contactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      contactMsg.textContent = "Sending message...";

      const formData = new FormData(contactForm);
      const payload = Object.fromEntries(formData.entries());

      try {
        // Send Brevo autoresponse to form submitter
        const response = await fetch(
          "/.netlify/functions/contact-autoresponse",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        );

        const json = await response.json();

        if (!response.ok)
          throw new Error(
            json.message || "Message failed to send. Please try again.",
          );
        contactMsg.textContent = "Message sent!";
        trackEvent("contact-send");
        console.log("Contact form response:", json.message);
        contactForm.reset();
      } catch (error) {
        console.error("Contact form error:", error);
        contactMsg.textContent = "Message failed to send. Please try again.";
      }
    });
  }
}

// Separate newsletter form initialization
export function initNewsletterForm() {
  // Newsletter form handler
  const newsletterForm = document.querySelector("#newsletter-form");
  const newsletterMsg = document.querySelector("#newsletter-submit-message");

  if (!newsletterForm || !newsletterMsg) {
    console.warn("Newsletter form elements not found");
    return;
  }

  if (newsletterForm) {
    newsletterForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      newsletterMsg.textContent = "Subscribing...";

      const email = newsletterForm.email.value;

      try {
        const response = await fetch(
          "/.netlify/functions/newsletter-double-opt-in",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email }),
          },
        );

        const data = await response.json();
        if (!response.ok)
          throw new Error(data.message || "Failed to subscribe");
        newsletterMsg.textContent = data.message || "Subscription successful!";
        trackEvent("newsletter-subscribe");
        console.log("Newsletter subscription response:", data.message);
        newsletterForm.reset();
      } catch (error) {
        newsletterMsg.textContent = "Subscription failed. Please try again.";
        console.error("Newsletter subscription error:", error.message);
      }
    });
  }
}
