<script lang="ts">
  import {getContext, onMount} from 'svelte';
  import {Swords} from '@lucide/svelte';
  import {Button} from '$lib/components/ui/button';
  import type {MainWindowState} from '$lib/types';
  import {getCooldownsContext} from '$lib/contexts/cooldownsContext';
  import {getWidgetsContext} from '$lib/contexts/widgetsContext.svelte.js';
  import {getNeuzosBridgeContext} from '$lib/contexts/neuzosBridgeContext';
  import {
    ACTION_PINS_VISIBILITY_CHANGED_EVENT,
    readActionPinsLatestPins,
    readActionPinsVisible,
    writeActionPinsLatestPins
  } from '$lib/localStorageStores';

  type Props = {
    onHasPinnedActionsChange?: (hasPinnedActions: boolean) => void;
  };

  let {onHasPinnedActionsChange}: Props = $props();

  const mainWindowState = getContext<MainWindowState>('mainWindowState');
  const cooldownsContext = getCooldownsContext();
  const widgetsContext = getWidgetsContext();
  const neuzosBridge = getNeuzosBridgeContext();

  const ACTION_PIN_WIDGET_TYPE = 'widget.builtin.action_pin';
  const ACTION_PAD_WIDGET_TYPE = 'widget.builtin.action_pad';

  let didInitPinPersistence = $state(false);
  let initialSavedLatestPinSessionIds: string[] = [];
  let showActionPins = $state(true);

  // Force reactivity for cooldown updates
  let cooldownTrigger = $state(0);

  // Helper to get action state that depends on cooldownTrigger for reactivity
  function getActionStateReactive(sessionId: string, actionId: string) {
    cooldownTrigger;
    return cooldownsContext.getActionState(sessionId, actionId);
  }

  // Helper to format cooldown time in mm:ss
  function formatCooldownTime(cooldownEndTime: number): string {
    if (!cooldownEndTime) return '';
    const remaining = Math.max(0, cooldownEndTime - Date.now());
    const totalSeconds = Math.ceil(remaining / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }

  function formatActionTooltip(action: any): string {
    const key = action.ingameKey ? String(action.ingameKey).toUpperCase() : 'Not set';
    return `${action.label} | Key: ${key} | Casttime: ${action.castTime}s | Cooldown: ${action.cooldown}s`;
  }

  function openActionPad(sessionId: string) {
    const existingActionPad = widgetsContext
      .getWidgetsByType(ACTION_PAD_WIDGET_TYPE)
      .find(widget => widget.data?.sessionId === sessionId);

    if (existingActionPad) {
      widgetsContext.showWidget(existingActionPad.id);
      return;
    }

    widgetsContext.createWidget(ACTION_PAD_WIDGET_TYPE, {sessionId});
  }

  function getSessionsWithActions(): string[] {
    return (
      mainWindowState.config.sessionActions
        ?.filter(sa => Array.isArray(sa.actions) && sa.actions.length > 0)
        .map(sa => sa.sessionId) ?? []
    );
  }

  function readSavedLatestPinSessionIds(): string[] {
    return readActionPinsLatestPins();
  }

  function writeSavedLatestPinSessionIds(sessionIds: string[]) {
    writeActionPinsLatestPins(sessionIds);
  }

  const actionPinWidgets = $derived(
    widgetsContext.widgets.filter(w => w.type === ACTION_PIN_WIDGET_TYPE && w.data?.sessionId)
  );

  const validSessionIdsWithActions = $derived(getSessionsWithActions());

  onMount(() => {
    const refreshActionPinsVisibility = () => {
      showActionPins = readActionPinsVisible();
    };
    const unsubscribe = cooldownsContext.subscribe(() => {
      cooldownTrigger++;
    });

    refreshActionPinsVisibility();
    window.addEventListener(ACTION_PINS_VISIBILITY_CHANGED_EVENT, refreshActionPinsVisibility);
    window.addEventListener('storage', refreshActionPinsVisibility);

    initialSavedLatestPinSessionIds = readSavedLatestPinSessionIds();
    didInitPinPersistence = true;

    const validSessionIds = new Set(validSessionIdsWithActions);
    if (validSessionIds.size > 0) {
      const existingPinnedSessionIds = new Set(
        actionPinWidgets
          .map(widget => widget.data?.sessionId)
          .filter((sessionId): sessionId is string => typeof sessionId === 'string')
      );

      const savedSessionIds = initialSavedLatestPinSessionIds.filter(sessionId => validSessionIds.has(sessionId));
      for (const sessionId of savedSessionIds) {
        if (!existingPinnedSessionIds.has(sessionId)) {
          widgetsContext.createWidget(ACTION_PIN_WIDGET_TYPE, {sessionId});
        }
      }
    }

    return () => {
      unsubscribe();
      window.removeEventListener(ACTION_PINS_VISIBILITY_CHANGED_EVENT, refreshActionPinsVisibility);
      window.removeEventListener('storage', refreshActionPinsVisibility);
    };
  });

  $effect(() => {
    if (!didInitPinPersistence) return;
    // An empty list can also mean that the config failed to load, so keep the saved pins.
    if (!mainWindowState.config.sessionActions?.length) return;

    const currentPinnedSessionIds = [
      ...new Set(
        widgetsContext
          .getWidgetsByType(ACTION_PIN_WIDGET_TYPE)
          .map(widget => widget.data?.sessionId)
          .filter((sessionId): sessionId is string => typeof sessionId === 'string')
      )
    ];

    writeSavedLatestPinSessionIds(currentPinnedSessionIds);
  });

  // Get all pinned actions from sessions that have action pad widgets (even if hidden)
  const pinnedActionsToShow = $derived.by(() => {
    if (!showActionPins) return [];

    const actionPadWidgets = actionPinWidgets;

    const result: Array<{
      sessionId: string;
      sessionLabel: string;
      actions: Array<any>;
    }> = [];

    actionPadWidgets.forEach(widget => {
      const sessionId = widget.data.sessionId;
      const sessionActions = mainWindowState.config.sessionActions?.find(sa => sa.sessionId === sessionId);

      if (sessionActions) {
        const pinnedActions = sessionActions.actions.filter(a => a.pinned);
        const session = mainWindowState.config.sessions.find(s => s.id === sessionId);
        result.push({
          sessionId,
          sessionLabel: session?.label || 'Unknown',
          actions: pinnedActions
        });
      }
    });

    return result;
  });

  $effect(() => {
    onHasPinnedActionsChange?.(pinnedActionsToShow.length > 0);
  });

  function triggerPinnedAction(sessionId: string, actionId: string) {
    // Check if action is ready
    if (!cooldownsContext.canUseAction(sessionId, actionId)) {
      console.log("Action on cooldown, ignoring");
      return;
    }

    // Find the session actions for this session
    const sessionActionsData = mainWindowState.config.sessionActions?.find(sa => sa.sessionId === sessionId);
    if (!sessionActionsData) {
      console.warn("No session actions found for session:", sessionId);
      return;
    }

    // Find the specific action
    const action = sessionActionsData.actions.find(a => a.id === actionId);
    if (!action) {
      console.warn("Action not found:", actionId, "in session:", sessionId);
      return;
    }

    console.log("Executing pinned action:", action.label, "for session:", sessionId);

    // Start cast FIRST to mark action as "in use" and prevent double-triggering
    if (action.castTime > 0) {
      cooldownsContext.startCast(sessionId, actionId, action.castTime);
    }

    // Send the key immediately to buffer/queue the action in-game
    sendActionKeyToSession(sessionId, action);

    // After cast time, start cooldown
    if (action.castTime > 0) {
      setTimeout(() => {
        if (action.cooldown > 0) {
          cooldownsContext.startCooldown(sessionId, actionId, action.cooldown);

          // Trigger cooldowns for all actions in the same category
          if (action.cooldownCategory && action.cooldownCategory.trim() !== '') {
            triggerCategoryCooldowns(sessionId, action.cooldownCategory, action.cooldown, actionId);
          }
        }
      }, action.castTime * 1000);
    } else {
      // No cast time, start cooldown immediately
      if (action.cooldown > 0) {
        cooldownsContext.startCooldown(sessionId, actionId, action.cooldown);

        // Trigger cooldowns for all actions in the same category
        if (action.cooldownCategory && action.cooldownCategory.trim() !== '') {
          triggerCategoryCooldowns(sessionId, action.cooldownCategory, action.cooldown, actionId);
        }
      }
    }
  }

  function triggerCategoryCooldowns(sessionId: string, category: string, cooldown: number, excludeActionId: string) {
    // Find the session actions for this session
    const sessionActionsData = mainWindowState.config.sessionActions?.find(sa => sa.sessionId === sessionId);
    if (!sessionActionsData) return;

    // Find all actions with the same category (excluding the one that was just triggered)
    const categoryActions = sessionActionsData.actions.filter(
      a => a.id !== excludeActionId &&
           a.cooldownCategory &&
           a.cooldownCategory.trim() === category.trim()
    );

    // Start cooldown for each action in the category
    categoryActions.forEach(categoryAction => {
      cooldownsContext.startCooldown(sessionId, categoryAction.id, cooldown);
    });
  }

  function sendActionKeyToSession(sessionId: string, action: any) {
    if (!action.ingameKey) return;
    neuzosBridge.sessions.sendKey(sessionId, action.ingameKey);
  }
</script>

<!-- Pinned Actions -->
{#if pinnedActionsToShow.length > 0}
  <div
    class="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent/30 text-muted-foreground"
    title="Action Pins"
  >
    <Swords class="size-4"/>
  </div>
{/if}

{#each pinnedActionsToShow as sessionPinned, sessionIndex (sessionPinned.sessionId)}
  {#if sessionIndex > 0}
    <div aria-hidden="true" class="h-7 w-px shrink-0 bg-border"></div>
  {/if}
  {#snippet sessionGroup()}
    {@const session = mainWindowState.config.sessions.find(s => s.id === sessionPinned.sessionId)}
    <div class="flex items-center gap-1 px-1.5 rounded-md bg-accent/30">
      {#if session}
        <button
          type="button"
          class="relative flex size-5 cursor-default items-center justify-center rounded p-0 transition-shadow hover:border-primary/70 hover:ring-1 hover:ring-primary/50 hover:shadow-sm hover:shadow-primary/10"
          title={sessionPinned.sessionLabel}
          ondblclick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            openActionPad(sessionPinned.sessionId);
          }}
        >
          <img
            src="icons/{session.icon.slug}.png"
            alt={sessionPinned.sessionLabel}
            class="h-full w-full object-contain"
          />
        </button>
      {/if}
      {#each sessionPinned.actions as action (action.id)}
      {@const state = getActionStateReactive(sessionPinned.sessionId, action.id)}
      {@const isOnCooldown = state.cooldownProgress > 0 || state.isCasting}
      {@const cooldownAngle = (1 - state.cooldownProgress) * 360}

        <Button
          variant="outline"
          size="icon-xs"
          class="relative size-7 p-0 overflow-hidden {isOnCooldown ? 'opacity-60' : ''}"
          onclick={() => !isOnCooldown && triggerPinnedAction(sessionPinned.sessionId, action.id)}
          title={formatActionTooltip(action)}
          disabled={isOnCooldown}
        >
          {#if action.icon?.slug}
            <img
              src="icons/{action.icon.slug}.png"
              alt={action.label}
              class="w-full h-full object-cover {state.isCasting ? 'brightness-150' : ''}"
            />
          {:else}
            <Swords class="h-4 w-4 {state.isCasting ? 'brightness-150' : ''}"/>
          {/if}

        <!-- Radial cooldown overlay -->
        {#if state.cooldownProgress > 0}
          <div class="absolute inset-0 right-0 top-0 pointer-events-none">
            <svg class="size-7" viewBox="0 0 48 48">
              <defs>
                <mask id="cooldown-mask-mainbar-{action.id}">
                  <rect width="48" height="48" fill="white" />
                  <path
                    d="M24,24 L24,0 A24,24 0 {cooldownAngle > 180 ? '1' : '0'},1 {24 + 24 * Math.sin(cooldownAngle * Math.PI / 180)},{24 - 24 * Math.cos(cooldownAngle * Math.PI / 180)} Z"
                    fill="black"
                  />
                </mask>
              </defs>
              <rect
                width="48"
                height="48"
                fill="rgba(0, 0, 0, 0.6)"
                mask="url(#cooldown-mask-mainbar-{action.id})"
              />
            </svg>
          </div>
        {/if}

        <!-- Casting overlay -->
        {#if state.isCasting}
          <div class="absolute inset-0 bg-white/30 pointer-events-none"></div>
        {/if}

        <!-- Cooldown Timer Display - positioned above overlays -->
        {#if state.cooldownProgress > 0 && state.cooldownEndTime > 0}
          <div class="absolute bottom-0 left-0 right-0 text-center text-[8px] font-bold text-white bg-black/60 px-0.5 pointer-events-none leading-tight z-10">
            {formatCooldownTime(state.cooldownEndTime)}
          </div>
        {/if}
      </Button>
      {/each}
    </div>
  {/snippet}
  {@render sessionGroup()}
{/each}

