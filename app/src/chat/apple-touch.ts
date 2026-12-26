/** Whether this is an iPhone or an iPad. Each browser there is Safari underneath, whatever its name, and only Safari has GestureEvent; a Mac
 *  has it too, but no touch screen. Asked when something happens, not at load. */
export const appleTouch = (): boolean => typeof window !== 'undefined' && 'GestureEvent' in window && navigator.maxTouchPoints > 0
