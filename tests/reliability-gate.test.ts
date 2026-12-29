import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { classifyTaskRoute } from "@/lib/service-os/ai-router";
import {
  buildContextualQuoteProposal,
  createEmptyConversation,
  detectArkIntent,
  findConversation,
  findConversationByOperationId,
  loadActiveConversationId,
  loadConversations,
  resolveConversationMarket,
  saveActiveConversationId,
  upsertConversation,
} from "@/lib/service-os/conversations";
import { findOperation, loadOperations, upsertOperation } from "@/lib/service-os/store";
import type { PostContext } from "@/lib/service-os/types";

/**
 * Documented iPhone Keyboard & Mobile Viewport Test Procedure
 * -----------------------------------------------------------
 * Viewports: 375×812 (iPhone SE/mini), 390×844 (iPhone 14/15), 430×932 (iPhone Pro Max), 1280×800 (Desktop).
 * Target browsers: iOS Safari, Instagram in-app browser (simulated via visualViewport resize in Chrome; physical iPhone test required before production).
 * Steps:
 *   1. Open /?view=chat in EN and ES at 375px, 390px, and 430px.
 *   2. Verify documentElement.scrollWidth <= window.innerWidth (0 horizontal overflow).
 *   3. Verify bottom composer sits directly above BottomNav with zero overlap and no permanent WhatsApp button competing with BottomNav.
 *   4. Focus composer textarea and trigger soft keyboard (visualViewport.height reduced by > 120px):
 *      - document.documentElement.dataset.keyboardOpen === "true"
 *      - BottomNav translates off-screen (pointer-events: none)
 *      - Fixed chat shell resizes to visualViewport.height + offsetTop so composer stays 100% visible above keyboard.
 *   5. Dismiss keyboard (restore visualViewport.height):
 *      - document.documentElement.dataset.keyboardOpen === "false"
 *      - BottomNav restores cleanly below composer with zero overlap.
 */

function installMockStorage() {
  const map = new Map<string, string>();
  const storage = {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: storage, dispatchEvent: () => true },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "localStorage", {
    value: storage,
    configurable: true,
    writable: true,
  });
  return map;
}

describe("ARK305 Reliability Gate — Honesty (No fake Live / Verified / Delivery times)", () => {
  it("never labels local contextual quotes Live or providers Verified and keeps price/availability/delivery UNCONFIRMED in EN and ES", () => {
    for (const locale of ["en", "es"] as const) {
      const quote = buildContextualQuoteProposal({
        prompt:
          locale === "es"
            ? "Necesito fotografía profesional y 3 reels en Miami"
            : "I need professional photography and 3 reels in Miami",
        intent: "hire_service",
        locale,
        marketId: "miami",
        marketLabel: "Miami",
        mode: "demo",
        conversationId: "conv-honesty-1",
        marginPct: 20,
      });

      assert.equal(quote.mode, "demo");
      assert.notEqual(quote.backendConfirmed, true);
      assert.equal(quote.items.length, 2);

      for (const item of quote.items) {
        assert.equal(item.pricingStatus, "unconfirmed");
        assert.equal(item.costCents, 0);
        assert.doesNotMatch(item.providerName, /\b(verified|verificado)\b/i);
        assert.doesNotMatch(item.slot, /\b48[–-]72h\b/i);
        assert.match(
          item.providerName,
          locale === "es" ? /SIN CONFIRMAR/i : /UNCONFIRMED/i,
        );
        assert.match(
          item.slot,
          locale === "es" ? /SIN CONFIRMAR/i : /UNCONFIRMED/i,
        );
      }
    }
  });
});

describe("ARK305 Reliability Gate — Explicit Location Overrides Post Context", () => {
  const californiaPost: PostContext = {
    postId: "post-ca-1",
    authorHandle: "itakaark",
    authorName: "Itaka ARK",
    caption: "Penthouse listing tour in San Jose",
    location: "San Jose, CA",
    priceLabel: "$1,850,000",
  };

  it("overrides California Feed post location when the user explicitly requests Miami, and preserves Miami on follow-ups", () => {
    const turn1 = resolveConversationMarket({
      prompt: "I need professional photography and 3 reels in Miami",
      postContext: californiaPost,
      fallbackMarketId: "san-francisco",
    });

    assert.equal(turn1.marketId, "miami");
    assert.equal(turn1.marketLabel, "Miami");
    assert.equal(turn1.overriddenByExplicitLocation, true);

    const quote1 = buildContextualQuoteProposal({
      prompt: "I need professional photography and 3 reels in Miami",
      intent: "hire_service",
      context: californiaPost,
      locale: "en",
      marketId: turn1.marketId,
      marketLabel: turn1.marketLabel,
      mode: "demo",
      conversationId: "conv-miami-override",
      marginPct: 20,
    });

    assert.equal(quote1.marketId, "miami");
    assert.equal(quote1.marketLabel, "Miami");
    for (const item of quote1.items) {
      assert.equal(item.marketLabel, "Miami");
    }
    for (const draft of quote1.contentDrafts) {
      assert.doesNotMatch(draft.hook, /San Jose/i);
    }

    // Follow-up changes only quantity — must retain Miami, NOT revert to California or San Francisco
    const turn2 = resolveConversationMarket({
      prompt: "Make it 5 reels instead",
      priorUserText: "I need professional photography and 3 reels in Miami",
      activeProposalMarketId: quote1.marketId,
      postContext: californiaPost,
      fallbackMarketId: "san-francisco",
    });

    assert.equal(turn2.marketId, "miami");
    assert.equal(turn2.marketLabel, "Miami");
  });

  it("uses linked post location when no explicit city is named in the prompt", () => {
    const turn = resolveConversationMarket({
      prompt: "I need photography and 3 reels",
      postContext: californiaPost,
      fallbackMarketId: "san-francisco",
    });

    assert.equal(turn.marketId, "bay-area");
    assert.equal(turn.marketLabel, "Bay Area (San Jose)");
    assert.equal(turn.overriddenByExplicitLocation, false);
  });

  it("preserves custom uncataloged post location across location-free follow-ups", () => {
    const orlandoPost: PostContext = {
      postId: "post-orl-1",
      authorHandle: "itakaark",
      authorName: "Itaka ARK",
      caption: "Villa listing in Orlando",
      location: "Orlando, FL",
    };

    const turn1 = resolveConversationMarket({
      prompt: "I need photography and 3 reels",
      postContext: orlandoPost,
      fallbackMarketId: "san-francisco",
    });
    assert.equal(turn1.marketLabel, "Orlando, FL");

    const turn2 = resolveConversationMarket({
      prompt: "Make it 5 reels",
      priorUserText: "I need photography and 3 reels",
      activeProposalMarketId: turn1.marketId,
      activeProposalMarketLabel: turn1.marketLabel,
      postContext: orlandoPost,
      fallbackMarketId: "san-francisco",
    });
    assert.equal(turn2.marketLabel, "Orlando, FL");
  });
});

describe("ARK305 Reliability Gate — Intent & Route Separation", () => {
  it("routes photography and filming bookings to hire_service and strong_reasoning (never AI video generation gpu_media)", () => {
    const servicePrompts = [
      "I need professional photography and 3 reels in Miami.",
      "Book a photographer for my event tomorrow",
      "Hi, book a videographer for 3 reels in Miami",
      "Can you film 3 reels in Miami?",
      "Film three clips of my restaurant",
      "Book a photographer at a hotel",
      "I need a private chef and a draft menu",
    ];

    for (const prompt of servicePrompts) {
      assert.equal(detectArkIntent(prompt), "hire_service", `Expected hire_service for: ${prompt}`);
      const route = classifyTaskRoute(prompt, "en");
      assert.equal(
        route.route.id,
        "strong_reasoning",
        `Expected strong_reasoning (not gpu_media) for: ${prompt}`,
      );
    }
  });

  it("keeps script-writing requests in generate_content and gpu_media without adding filming line items", () => {
    const scriptPrompts = [
      "Write 3 short Reel scripts for my business.",
      "Write three reel scripts for a videographer",
    ];

    for (const prompt of scriptPrompts) {
      assert.equal(detectArkIntent(prompt), "generate_content", `Expected generate_content for: ${prompt}`);
      const route = classifyTaskRoute(prompt, "en");
      assert.equal(route.route.id, "gpu_media", `Expected gpu_media for: ${prompt}`);

      const proposal = buildContextualQuoteProposal({
        prompt,
        intent: "generate_content",
        locale: "en",
        marketId: "miami",
        marketLabel: "Miami",
        mode: "demo",
        conversationId: "conv-scripts",
        marginPct: 20,
      });

      assert.equal(proposal.items.length, 0);
      assert.equal(proposal.contentDrafts.length, 3);
      assert.doesNotMatch(proposal.contentDrafts[0].format, /Property/i);
    }

    const linkedInProposal = buildContextualQuoteProposal({
      prompt: "Write a LinkedIn post for my agency",
      intent: "generate_content",
      locale: "en",
      marketId: "miami",
      marketLabel: "Miami",
      mode: "demo",
      conversationId: "conv-linkedin",
      marginPct: 20,
    });
    assert.equal(linkedInProposal.items.length, 0);
    assert.equal(linkedInProposal.contentDrafts[0].channel, "LinkedIn");
    assert.match(linkedInProposal.contentDrafts[0].format, /^LinkedIn 1/);
    assert.doesNotMatch(linkedInProposal.contentDrafts[0].caption, /\bscript\b/i);

    const nonPropertyPostLinkedIn = buildContextualQuoteProposal({
      prompt: "Write a LinkedIn post about this post",
      intent: "generate_content",
      context: {
        postId: "post-cafe-1",
        authorHandle: "@roastlab",
        authorName: "Roast Lab",
        caption: "Opening our weekend espresso bar with single-origin beans",
        location: "Miami",
      },
      locale: "en",
      marketId: "miami",
      marketLabel: "Miami",
      mode: "demo",
      conversationId: "conv-non-prop",
      marginPct: 20,
    });
    assert.doesNotMatch(nonPropertyPostLinkedIn.contentDrafts[0].format, /Property/i);

    const denverMarket = resolveConversationMarket({
      prompt: "Write 5 LinkedIn posts for a condo in Denver",
      fallbackMarketId: "san-francisco",
    });
    assert.equal(denverMarket.marketLabel, "Denver");
    const denverLinkedIn = buildContextualQuoteProposal({
      prompt: "Write 5 LinkedIn posts for a condo in Denver",
      intent: "generate_content",
      locale: "en",
      marketId: denverMarket.marketId,
      marketLabel: denverMarket.marketLabel,
      mode: "demo",
      conversationId: "conv-denver",
      marginPct: 20,
    });
    assert.equal(denverLinkedIn.contentDrafts.length, 5);
    assert.equal(new Set(denverLinkedIn.contentDrafts.map((d) => d.hook)).size, 5);
    assert.match(denverLinkedIn.contentDrafts[0].hook, /Denver/);
    assert.doesNotMatch(denverLinkedIn.contentDrafts[0].hook, /San Francisco/);
  });

  it("keeps ordinary chat, greetings, acknowledgments, and explanatory questions conversational (analyze_info)", () => {
    const conversationalPrompts = [
      "Hola",
      "Hi, how are you?",
      "Thanks for the quote",
      "Gracias por la cotización",
      "Explain how to write a Reel script",
      "Where is the film location?",
    ];

    for (const prompt of conversationalPrompts) {
      assert.equal(detectArkIntent(prompt), "analyze_info", `Expected analyze_info for: ${prompt}`);
    }
  });

  it("preserves property context on follow-up reels but switches to business templates when a new business subject is named", () => {
    const followUpProperty = buildContextualQuoteProposal({
      prompt: "Write five more reels",
      priorContextText: "Draft 3 reel scripts for my Miami condo listing",
      intent: "generate_content",
      locale: "en",
      marketId: "miami",
      marketLabel: "Miami",
      mode: "demo",
      conversationId: "conv-prop-1",
      marginPct: 20,
    });
    assert.match(followUpProperty.contentDrafts[0].format, /Property/i);

    const newSubjectBusiness = buildContextualQuoteProposal({
      prompt: "Write 3 Reel scripts for my bakery",
      priorContextText: "Draft 3 reel scripts for my Miami condo listing",
      intent: "generate_content",
      locale: "en",
      marketId: "miami",
      marketLabel: "Miami",
      mode: "demo",
      conversationId: "conv-prop-1",
      marginPct: 20,
    });
    assert.doesNotMatch(newSubjectBusiness.contentDrafts[0].format, /Property/i);
  });
});

describe("ARK305 Reliability Gate — Persistence across Refresh, New Chat & Activity Reopen (EN/ES)", () => {
  beforeEach(() => {
    installMockStorage();
  });

  it("preserves edited drafts and exact quote IDs across New Chat and simulated refresh in EN and ES", () => {
    for (const locale of ["en", "es"] as const) {
      const scope = `user-test-${locale}`;
      const conv1 = createEmptyConversation(undefined, locale);
      const quote1 = buildContextualQuoteProposal({
        prompt:
          locale === "es"
            ? "Fotografía y 3 reels en Miami"
            : "Photography and 3 reels in Miami",
        intent: "hire_service",
        locale,
        marketId: "miami",
        marketLabel: "Miami",
        mode: "demo",
        conversationId: conv1.id,
        marginPct: 20,
      });

      // Edit draft before saving
      quote1.contentDrafts[0].hook =
        locale === "es" ? "Hook editado Miami" : "Edited Miami hook";
      upsertOperation(quote1, scope);

      const savedConv1 = {
        ...conv1,
        title: "Miami shoot",
        intent: "hire_service" as const,
        operationId: quote1.id,
        draftText: locale === "es" ? "Borrador pendiente" : "Pending draft note",
      };
      upsertConversation(savedConv1, scope);
      saveActiveConversationId(savedConv1.id, scope);

      // Start New Chat — must NEVER cancel or overwrite quote1
      const conv2 = createEmptyConversation(undefined, locale);
      upsertConversation(conv2, scope);
      saveActiveConversationId(conv2.id, scope);

      assert.equal(loadActiveConversationId(scope), conv2.id);
      assert.equal(loadConversations(scope).length, 2);

      // Simulate refresh and reopen original quote from Activity by exact ID
      const reloadedOp = findOperation(quote1.id, scope);
      assert.ok(reloadedOp);
      assert.equal(reloadedOp.id, quote1.id);
      assert.equal(reloadedOp.status, "awaiting_approval");
      assert.equal(reloadedOp.marketId, "miami");
      assert.equal(
        reloadedOp.contentDrafts[0].hook,
        locale === "es" ? "Hook editado Miami" : "Edited Miami hook",
      );

      const reopenedConv = findConversationByOperationId(quote1.id, scope);
      assert.ok(reopenedConv);
      assert.equal(reopenedConv.id, conv1.id);
      assert.equal(
        reopenedConv.draftText,
        locale === "es" ? "Borrador pendiente" : "Pending draft note",
      );
      assert.ok(findConversation(conv1.id, scope));
      assert.equal(loadOperations(scope).length, 1);
    }
  });
});
