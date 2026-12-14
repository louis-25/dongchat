"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import useAuth, { AUTH_QUERY_KEY } from "@/hooks/useAuth";
import { COACH_QUERY_KEY } from "@/hooks/useCoach";
import { FRIENDS_QUERY_KEY } from "@/hooks/useFriends";
import { ROOMS_QUERY_KEY, useRooms } from "@/hooks/useRooms";
import { withProfile } from "@/lib/chat-state";
import { getErrorMessage } from "@/lib/error-handler";
import { createThrottle } from "@/lib/throttle";
import { getCurrentSessionId, signOut } from "@/services/auth";
import { subscribeRoom, subscribeUser } from "@/services/realtime";
import type { Room, RoomEvent } from "@/types/domain";

type RoomListener = (e: RoomEvent) => void;

type ChatContextValue = {
  // 참여 중인 모든 방의 이벤트를 받는다. 반환값으로 해제.
  onRoomEvent: (listener: RoomListener) => () => void;
  // 지금 화면에 열려 있는 방(방 화면이 아니면 null). 알림·안 읽은 수 판단용이라 렌더하지 않는다.
  setViewingRoom: (id: number | null) => void;
  isViewing: (id: number) => boolean;
  // 참여하지 않은 방도 room 채널을 구독한다(관리자 열람). 반환값으로 해제.
  watchRoom: (roomId: number) => () => void;
};

const ChatContext = createContext<ChatContextValue | null>(null);

export const useChat = () => {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat은 ChatProvider 안에서만 사용할 수 있습니다.");
  return ctx;
};

// Realtime 구독 허브(§8.3): 참여 중인 방마다 room 채널, 본인 user 채널 하나.
export const ChatProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  const { data: rooms = [] } = useRooms();
  const listeners = useRef(new Set<RoomListener>());
  const roomSubs = useRef(new Map<number, () => void>());
  const viewingRoom = useRef<number | null>(null);
  const [watched, setWatched] = useState<number[]>([]);

  const refreshRooms = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY }),
    [queryClient],
  );

  // 내가 빠진 방은 응답을 기다리지 않고 캐시에서 바로 뺀다 → 선택 이동·채널 해제가 즉시 일어난다(§8.3).
  const dropRoom = useCallback(
    (roomId: number) => queryClient.setQueryData<Room[]>(ROOMS_QUERY_KEY, (prev) => prev?.filter((r) => r.id !== roomId)),
    [queryClient],
  );

  const emit = useCallback(
    (e: RoomEvent) => {
      // 멤버 변동(강퇴·나가기·방장 승계)은 방 목록·참여자에 반영
      if (e.type === "member_added") void refreshRooms(); // 인원 수·참여자
      if (e.type === "member_removed") {
        if (e.userId === userId) dropRoom(e.roomId);
        void refreshRooms();
      }
      listeners.current.forEach((listener) => listener(e));
    },
    [refreshRooms, dropRoom, userId],
  );

  // 방 채널은 목록과의 차이만 구독/해제한다(같은 토픽을 해제 직후 다시 만들면 해제 중인 채널을 돌려받을 수 있음).
  useEffect(() => {
    const subs = roomSubs.current;
    if (!userId) return;
    const wanted = new Set([...rooms.map((r) => r.id), ...watched]);
    for (const [id, unsubscribe] of subs) {
      if (!wanted.has(id)) {
        unsubscribe();
        subs.delete(id);
      }
    }
    for (const id of wanted) {
      if (!subs.has(id)) subs.set(id, subscribeRoom(id, emit));
    }
  }, [rooms, watched, userId, emit]);

  useEffect(() => {
    const subs = roomSubs.current;
    return () => {
      subs.forEach((unsubscribe) => unsubscribe());
      subs.clear();
    };
  }, []);

  // 본인 채널: 방 초대·제외는 목록 갱신, 강제 로그아웃은 즉시 로그아웃(§9).
  useEffect(() => {
    if (!userId) return;
    // 재연결 재시도마다 확인 요청이 쌓이지 않게 10초에 한 번만(첫 확인은 항상 실행)
    const allowResync = createThrottle(10_000);
    return subscribeUser(userId, async (e) => {
      if (e.type === "profile_updated") {
        // 방 목록·채팅 화면은 받은 값으로 바로 고치고, 친구 목록·내 정보는 다시 받는다.
        const rooms = queryClient.getQueryData<Room[]>(ROOMS_QUERY_KEY) ?? [];
        queryClient.setQueryData<Room[]>(ROOMS_QUERY_KEY, (prev) =>
          prev?.map((r) => ({ ...r, participants: withProfile(r.participants, e.profile) })),
        );
        for (const r of rooms) {
          if (r.participants.some((p) => p.user.id === e.profile.id)) emit({ type: "profile_updated", roomId: r.id, profile: e.profile });
        }
        void queryClient.invalidateQueries({ queryKey: FRIENDS_QUERY_KEY });
        if (e.profile.id === userId) void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
        return;
      }
      if (e.type === "coach_request_updated") {
        void queryClient.invalidateQueries({ queryKey: COACH_QUERY_KEY }); // 운동 탭: 요청 상태·새 계획
        return;
      }
      if (e.type !== "force_logout") {
        if (e.type === "member_removed") dropRoom(e.roomId); // 방 채널 권한이 사라져 room 이벤트는 못 받을 수 있다
        void refreshRooms();
        return;
      }
      // 다른 기기의 세션 삭제(그 기기 로그아웃)는 무시한다. 내 탭에서 로그아웃한 직후라면 세션이 없어 역시 무시
      // (로컬 세션이 먼저 사라지는 경우는 이미 SIGNED_OUT으로 로그아웃된 상태다).
      if (e.sessionId && e.sessionId !== (await getCurrentSessionId())) return;
      toast.error(getErrorMessage({ code: "AUTH_SESSION_REVOKED" }), { id: "auth-session-revoked" });
      await signOut(); // SIGNED_OUT → useAuth가 캐시를 비우고 /login으로
    }, () => {
      if (!allowResync()) return;
      // 구독 전(로그인 직후·재연결)에 보낸 통지는 받지 못하고, 그사이 무효화된 세션은 가입 자체가 거부된다.
      // 어느 쪽이든 세션 상태(get_me)와 방 목록을 다시 확인(§8.3) → 무효면 AUTH_SESSION_REVOKED로 useAuth가 로그아웃.
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
      void refreshRooms();
    });
  }, [userId, refreshRooms, dropRoom, queryClient, emit]);

  const onRoomEvent = useCallback((listener: RoomListener) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);
  const setViewingRoom = useCallback((id: number | null) => {
    viewingRoom.current = id;
  }, []);
  const isViewing = useCallback((id: number) => viewingRoom.current === id, []);
  const watchRoom = useCallback((roomId: number) => {
    setWatched((prev) => [...prev, roomId]);
    return () =>
      setWatched((prev) => {
        const i = prev.indexOf(roomId);
        return i < 0 ? prev : [...prev.slice(0, i), ...prev.slice(i + 1)];
      });
  }, []);

  const value = useMemo(
    () => ({ onRoomEvent, setViewingRoom, isViewing, watchRoom }),
    [onRoomEvent, setViewingRoom, isViewing, watchRoom],
  );
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
};
