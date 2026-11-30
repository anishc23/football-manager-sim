import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { sessionApi } from '../api/session'

export function useSession() {
  return useQuery({ queryKey: ['session'], queryFn: sessionApi.get })
}

export function useSelectClub() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (clubId: number) => sessionApi.selectClub(clubId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['session'] }),
  })
}

export function useSwitchClub() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => sessionApi.switchClub(),
    onSuccess: () => queryClient.invalidateQueries(),
  })
}

export function useNewGame() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => sessionApi.newGame(),
    onSuccess: () => queryClient.invalidateQueries(),
  })
}
