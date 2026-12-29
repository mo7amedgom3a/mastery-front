import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { addStudyNote, clearStudyMemory, deleteStudyNote, studyKeys, studyQueries, switchStudyMemory, type StudyMemory, type StudyNoteAdd } from "@/lib/api/study";
import { studentMemoryKeys } from "@/lib/api/student-memory";

/** What the agent remembers about the student. Deleting shows at once; a refused change brings the list back. */
export function useMemory({ enabled = true }: { enabled?: boolean } = {}) {
  const queryClient = useQueryClient();
  const key = studyKeys.memory();
  const memory = useQuery({ ...studyQueries.memory(), enabled });

  const change = async (next: (memory: StudyMemory) => StudyMemory) => {
    await queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData<StudyMemory>(key, (current) => (current ? next(current) : current));
  };
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  // One at a time, so a slow delete never brings back a note that a later one removed.
  const scope = { id: "study-memory" };
  // «رؤى التعلم» shows the same notes.
  const onSettled = () => queryClient.invalidateQueries({ queryKey: studentMemoryKeys.all });

  const remove = useMutation({
    scope,
    onSettled,
    mutationFn: deleteStudyNote,
    onMutate: (id: string) => change((current) => ({ ...current, notes: current.notes.filter((note) => note.memory_id !== id) })),
    onError: refresh,
  });
  const clear = useMutation({ scope, onSettled, mutationFn: clearStudyMemory, onSuccess: () => change((current) => ({ ...current, notes: [] })) });
  const turn = useMutation({
    scope,
    onSettled,
    mutationFn: switchStudyMemory,
    onMutate: (on: boolean) => change((current) => ({ ...current, enabled: on })),
    onError: refresh,
  });
  const add = useMutation({
    scope,
    onSettled,
    mutationFn: (note: StudyNoteAdd) => addStudyNote(note),
    onSuccess: (note) => change((current) => ({ ...current, notes: [...current.notes.filter((item) => item.memory_id !== note.memory_id), note] })),
  });
  return { memory, remove, clear, turn, add };
}
