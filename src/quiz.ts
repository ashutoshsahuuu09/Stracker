import type { QuizAttempt, Video } from './types.ts'

// Original topic practice, selected by title; these are not video transcripts.
type Entry = [prompt: string, answer: string, distractor1: string, distractor2: string, explanation: string]
interface Topic { id: string; name: string; match: RegExp; entries: Entry[] }
export interface QuizQuestion { prompt: string; options?: string[]; correct?: number; explanation: string }
export interface LessonQuizData { id: string; topic: string; kind: 'choice' | 'recall'; questions: QuizQuestion[] }

export const topics: Topic[] = [
  { id: 'git', name: 'Git and version control', match: /\bgit\b|\bgithub\b/i, entries: [
    ['What does a Git commit record?', 'A snapshot of staged changes', 'Every file on your computer', 'Only files downloaded from GitHub', 'A commit records the staged snapshot and its metadata in the repository history.'],
    ['Which command stages a file for the next commit?', 'git add', 'git log', 'git status', 'git add updates the staging area; committing records that staged content.'],
    ['What is a branch useful for?', 'Developing a line of work independently', 'Automatically deleting older commits', 'Encrypting the working directory', 'Branches let work proceed independently before changes are integrated.'],
    ['Which command shows changes and staging status?', 'git status', 'git init', 'git clone', 'git status reports staged, unstaged, and untracked files.'],
    ['What should you do when a merge has conflicts?', 'Resolve conflicting edits and commit the result', 'Assume Git always chooses the correct version', 'Delete the entire repository', 'Conflicting changes need review, resolution, staging, and a commit.'],
    ['How does git fetch differ from git pull?', 'Fetch downloads remote updates without integrating them into the current branch', 'Fetch always overwrites local edits', 'Fetch creates a GitHub account', 'Pull fetches and then integrates updates; fetch alone does not integrate them into the current branch.'],
  ] },
  { id: 'complexity', name: 'Time and space complexity', match: /complexity|big\s*o|asymptotic/i, entries: [
    ['What does O(n) describe?', 'An asymptotic upper bound proportional to input size', 'Exactly n milliseconds on every computer', 'An algorithm that uses no memory', 'Big O describes growth bounds, not a fixed running time.'],
    ['Two nested loops each run n times. What is their total iteration count?', 'n squared', '2n', 'log n', 'Each of n outer iterations performs n inner iterations.'],
    ['What is the time complexity of halving a search interval each step?', 'O(log n)', 'O(n squared)', 'O(n factorial)', 'Repeated halving takes logarithmically many steps.'],
    ['What does auxiliary space measure?', 'Extra working memory used by an algorithm', 'Only the size of the input', 'The speed of the processor', 'Auxiliary space excludes storage for the input itself.'],
    ['A linear pass followed by another linear pass takes what time?', 'O(n)', 'O(n squared)', 'O(1)', 'Sequential passes add to 2n operations, which is linear growth.'],
    ['Which growth rate eventually increases fastest?', 'O(n squared)', 'O(n log n)', 'O(n)', 'A quadratic bound grows faster than linear or n log n bounds as n increases.'],
  ] },
  { id: 'binary-search', name: 'Binary search', match: /binary search|binarysearch/i, entries: [
    ['What property does standard binary search require?', 'The data is sorted by the comparison key', 'Every value is unique', 'The array has an even length', 'Sorted order allows one half of the search range to be discarded safely.'],
    ['If the middle value is smaller than the target in ascending order, where do you search next?', 'The right half', 'The left half', 'Both halves in full', 'All values at or left of the middle are too small.'],
    ['What is the worst-case time for binary search on an array?', 'O(log n)', 'O(n squared)', 'O(n)', 'The candidate interval is approximately halved on each iteration.'],
    ['Which midpoint formula avoids adding two potentially large indices?', 'low + floor((high - low) / 2)', 'low + high', 'floor(high / 2)', 'Adding half the distance to low avoids the overflow risk of low + high in fixed-width arithmetic.'],
    ['With an inclusive interval, when is the target absent?', 'When low exceeds high', 'Whenever low equals high', 'After the first comparison', 'An interval with low greater than high is empty.'],
    ['How do you find the first occurrence when duplicates exist?', 'Save a match and continue searching to its left', 'Always return the first midpoint checked', 'Search only to the right after a match', 'An earlier equal element may exist in the remaining left interval.'],
  ] },
  { id: 'linked-list', name: 'Linked lists', match: /linked\s*lists?/i, entries: [
    ['What does a singly linked list node usually contain?', 'A value and a reference to the next node', 'All values in the list', 'Only an array index', 'Each node links its value to the next node.'],
    ['What is the cost of finding the kth node from the head?', 'O(k)', 'O(1) for every k', 'O(log k)', 'A linked list generally requires walking through the preceding nodes.'],
    ['What is the cost of inserting a node at the head?', 'O(1)', 'O(n squared)', 'O(n log n)', 'Only the new node link and the head reference need updating.'],
    ['Why save the next node before reversing a link?', 'To preserve access to the unprocessed remainder', 'To sort the node values', 'To create a second list automatically', 'Overwriting a next pointer without saving it can lose the remaining chain.'],
    ['How can two pointers detect a cycle?', 'Move one pointer one step and the other two steps until they meet or reach the end', 'Keep both pointers at the head', 'Compare only the first and last values', 'In a cycle, the faster pointer eventually catches the slower one.'],
    ['What additional link does a doubly linked node have?', 'A reference to the previous node', 'A reference to every other node', 'A binary search index', 'A previous link enables traversal in both directions.'],
  ] },
  { id: 'stack-queue', name: 'Stacks and queues', match: /\bstacks?\b|\bqueues?\b/i, entries: [
    ['Which removal order does a stack use?', 'Last in, first out', 'First in, first out', 'Smallest value first', 'The most recently pushed item is the first to be popped.'],
    ['Which removal order does a standard queue use?', 'First in, first out', 'Last in, first out', 'Largest value first', 'A queue removes items in their arrival order.'],
    ['Which structure naturally checks balanced parentheses?', 'A stack', 'A single counter for every bracket type', 'A sorted array of characters', 'A stack remembers opening brackets in the order needed to match their closing brackets.'],
    ['Which structure supports breadth-first traversal?', 'A queue', 'A stack alone', 'A sorted list of visited labels', 'A queue processes discovered nodes in arrival order, giving level-by-level traversal.'],
    ['What does peek normally do?', 'Reads the next item without removing it', 'Removes all items', 'Reverses the structure', 'Peek inspects the top or front without changing the structure.'],
    ['What should a pop or dequeue operation handle?', 'An empty structure', 'Only values larger than zero', 'Only structures with an even size', 'Removing from an empty structure needs a defined error or empty-result behavior.'],
  ] },
  { id: 'recursion', name: 'Recursion and backtracking', match: /recurs|backtrack/i, entries: [
    ['What is the purpose of a base case?', 'To stop recursion on a directly solvable case', 'To call the function again forever', 'To sort the input automatically', 'A base case returns without making another recursive call.'],
    ['How should a recursive step relate to the base case?', 'It should move toward a base case', 'It should always increase the problem size', 'It should ignore termination', 'Each recursive path needs progress toward termination.'],
    ['Where are active recursive calls typically tracked?', 'On the call stack', 'Only in the source file', 'In a sorted output array', 'Stack frames retain local state and return locations for active calls.'],
    ['What often happens with recursion that never reaches a base case?', 'The call stack is exhausted', 'The compiler always supplies an answer', 'The result is automatically zero', 'Unbounded recursive calls can cause stack overflow or a recursion-limit error.'],
    ['What is backtracking?', 'Trying a choice and undoing it before exploring another', 'Never revisiting a decision', 'Sorting every intermediate result', 'Backtracking explores alternatives while restoring state between branches.'],
    ['What does memoization add to a recursive solution?', 'A cache of results for previously solved states', 'A guarantee of constant memory', 'Removal of every base case', 'Caching can avoid repeated work when the same subproblem occurs again.'],
  ] },
  { id: 'sorting', name: 'Sorting algorithms', match: /\bsort(?:ing)?\b|bubblesort|mergesort|quicksort/i, entries: [
    ['What does a stable sort preserve?', 'The relative order of equal-key items', 'The original position of every item', 'Only the largest element', 'Equal-key records keep their previous relative order under a stable sort.'],
    ['What is merge sort’s usual worst-case time complexity?', 'O(n log n)', 'O(n squared)', 'O(1)', 'Logarithmically many merge levels each process a total of n elements.'],
    ['What is the role of a pivot in quicksort?', 'To partition items into comparison-based groups', 'To guarantee that no comparisons occur', 'To store the total array length', 'Partitioning places values on the appropriate side of a pivot before recursive sorting.'],
    ['What is insertion sort’s best-case time on an already sorted array?', 'O(n)', 'O(n squared)', 'O(n factorial)', 'Each next item is already in order, so only a linear number of checks is needed.'],
    ['How does selection sort choose the next item in ascending order?', 'Finds the minimum in the unsorted portion', 'Always chooses the middle item', 'Chooses a random value without comparison', 'Selection sort repeatedly places the smallest remaining item into position.'],
    ['What can cause basic quicksort to take O(n squared) time?', 'Repeatedly very unbalanced partitions', 'Every partition splitting evenly', 'Having any duplicate at all', 'Repeated partitions of sizes zero and n minus one lead to quadratic work.'],
  ] },
  { id: 'arrays', name: 'Arrays', match: /\barrays?\b|\bmatri(?:x|ces)\b/i, entries: [
    ['What is the first index in a zero-indexed array?', '0', '1', '-1', 'Zero-based indexing counts offsets from the first element.'],
    ['What is the last valid index of a nonempty array with n elements?', 'n - 1', 'n', 'n + 1', 'Valid zero-based indices run from zero through n minus one.'],
    ['What is the usual cost of accessing a known array index?', 'O(1)', 'O(n)', 'O(n log n)', 'Direct indexing locates an element without scanning earlier elements.'],
    ['What is the worst-case cost of linear search?', 'O(n)', 'O(1)', 'O(log n)', 'Linear search may inspect every element.'],
    ['Why can insertion near the front of a packed array take O(n)?', 'Later elements may need shifting', 'Every value must be sorted first', 'The array must be converted into a tree', 'Making room at the front can require moving all existing elements.'],
    ['What should happen before accessing an index?', 'Ensure the index is within the valid bounds', 'Assume negative indices work in every language', 'Always increase the array length by one', 'Out-of-range accesses can fail or behave unsafely, depending on the language.'],
  ] },
  { id: 'strings', name: 'Strings', match: /\bstrings?\b|palindrome|substring/i, entries: [
    ['What is a string?', 'A sequence of text units', 'Always a single integer', 'A collection with no ordering', 'Strings represent ordered text; encoding determines how text units map to characters.'],
    ['What makes a sequence a palindrome?', 'It reads the same forward and backward', 'All of its characters differ', 'It contains only digits', 'A palindrome is equal to its reversal under the chosen comparison rules.'],
    ['How does a substring differ from a subsequence?', 'A substring must be contiguous', 'A subsequence must be contiguous', 'They always mean the same thing', 'A subsequence can skip elements while preserving order; a substring cannot.'],
    ['How can you check whether two strings are anagrams?', 'Compare their character frequencies under the same normalization rules', 'Compare only their first characters', 'Check whether either string is sorted', 'Anagrams contain the same characters with the same counts.'],
    ['What does string immutability mean?', 'An existing string value cannot be changed in place', 'No new strings can be created', 'Strings can never be compared', 'Operations on immutable strings produce new values rather than changing the original value.'],
    ['How can two pointers check a palindrome?', 'Compare both ends and move inward', 'Compare the first character only', 'Sort the string and discard the original', 'Mirrored characters must match until the pointers meet or cross.'],
  ] },
  { id: 'trees', name: 'Trees', match: /\btrees?\b|\bbst\b/i, entries: [
    ['What is the root of a rooted tree?', 'The node with no parent', 'Every node with no children', 'The node with the largest value', 'The root is the starting node and has no parent.'],
    ['What is a leaf?', 'A node with no children', 'A node with exactly two children', 'The first inserted value in every tree', 'Leaves are terminal nodes without children.'],
    ['How many children can a binary tree node have?', 'At most two', 'Exactly two in every case', 'Any number', 'Binary trees allow zero, one, or two children per node.'],
    ['What order does inorder traversal use?', 'Left subtree, node, right subtree', 'Node, right subtree, left subtree', 'Right subtree, left subtree, node', 'Inorder visits the current node between its left and right subtrees.'],
    ['What does inorder traversal of a binary search tree yield?', 'Keys in sorted order', 'Keys in insertion order in all cases', 'Only the leaf keys', 'The search-tree ordering makes inorder traversal sorted.'],
    ['Why does tree balance matter for search?', 'It keeps height small and avoids long search paths', 'It removes the need to compare keys', 'It guarantees that every node is a leaf', 'Search follows a path whose length depends on height; a skewed tree can have linear height.'],
  ] },
  { id: 'graphs', name: 'Graphs', match: /\bgraphs?\b|\bbfs\b|\bdfs\b/i, entries: [
    ['What are the basic parts of a graph?', 'Vertices and edges', 'Only sorted arrays', 'Only roots and leaves', 'Vertices represent entities and edges represent connections.'],
    ['What makes a graph directed?', 'Edges have a direction', 'All vertices have the same degree', 'Every vertex connects to every other vertex', 'A directed edge goes from one vertex to another in a specified direction.'],
    ['Why track visited vertices during traversal?', 'To avoid repeatedly processing vertices and cycles', 'To sort all edge weights', 'To make disconnected vertices adjacent', 'A visited set prevents endless revisiting and repeated work.'],
    ['Which traversal finds shortest paths by edge count in an unweighted graph?', 'Breadth-first search', 'Depth-first search in all cases', 'Any random walk', 'BFS explores paths in increasing numbers of edges.'],
    ['What does an adjacency list store?', 'The neighbors of each vertex', 'Only the number of vertices', 'Every possible path', 'An adjacency list records outgoing or adjacent connections for each vertex.'],
    ['Why might traversal from one starting vertex miss some vertices?', 'The graph can have disconnected components', 'Visited sets always delete vertices', 'Graphs cannot contain more than one edge', 'Vertices outside the start vertex’s reachable component need separate traversal starts.'],
  ] },
  { id: 'dp', name: 'Dynamic programming', match: /dynamic programming|\bdp\b|memoiz|tabulation/i, entries: [
    ['What does dynamic programming typically reuse?', 'Solutions to overlapping subproblems', 'Only the final output string', 'Randomly chosen guesses', 'Repeated subproblem results can be stored and reused.'],
    ['What is a DP state?', 'The information that identifies a subproblem', 'The programming language version', 'Every variable in every program', 'A well-defined state captures the information needed to solve a particular subproblem.'],
    ['What does a recurrence describe?', 'How a state’s result depends on other states', 'Only the input file name', 'A mandatory recursive implementation', 'A recurrence specifies dependencies regardless of whether the implementation is recursive or iterative.'],
    ['How does tabulation usually compute results?', 'Builds a table in dependency order', 'Calls only the largest state with no smaller results', 'Ignores base cases', 'Bottom-up computation solves dependencies before the states that need them.'],
    ['Why are base cases necessary?', 'They supply known answers to start the recurrence', 'They guarantee constant-time algorithms', 'They replace every transition', 'Base cases anchor the computation so larger states can be derived.'],
    ['When can a DP table use less space?', 'When only a limited set of earlier states is still needed', 'Whenever its entries are integers', 'Only when all answers are zero', 'Discarding states that will never be read again can reduce storage.'],
  ] },
  { id: 'oop', name: 'Object-oriented programming', match: /\boop\b|object.oriented|inheritance|polymorphism|encapsulation|\bclasses\b/i, entries: [
    ['How does a class relate to an object?', 'A class defines a type whose instances are objects', 'Every class is a separate operating system', 'An object must contain every class', 'Objects are instances with behavior and state defined by their class.'],
    ['What is encapsulation?', 'Keeping related state and behavior together behind a controlled interface', 'Making every field public', 'Copying all code into one function', 'Encapsulation helps maintain invariants by controlling access to internal state.'],
    ['What does inheritance express?', 'A derived type builds on a base type', 'Two objects always have identical state', 'Every method must be static', 'Inheritance allows a derived type to extend or specialize a base type.'],
    ['What is polymorphism?', 'A common interface supporting different implementations', 'One method always returning the same value', 'Eliminating all objects', 'Different types can respond to the same interface with their own behavior.'],
    ['What does a constructor normally help do?', 'Initialize a new object', 'Destroy every object in memory', 'Sort the source code', 'Construction establishes the initial state of an instance.'],
    ['What does composition model?', 'An object containing or using other objects', 'A class inheriting from itself', 'A method with no parameters', 'Composition builds larger behavior from collaborating parts.'],
  ] },
  { id: 'html', name: 'HTML', match: /\bhtml\b/i, entries: [
    ['What is HTML primarily used for?', 'Structuring web content', 'Managing database transactions', 'Compiling operating systems', 'HTML marks up the structure and meaning of web content.'],
    ['Which element creates a link?', '<a>', '<p>', '<section>', 'An anchor with an href creates a hyperlink.'],
    ['What does the alt attribute provide for an image?', 'A text alternative', 'A required background color', 'A download password', 'Alternative text conveys the image’s purpose when it cannot be seen.'],
    ['Which element represents a top-level heading?', '<h1>', '<footer>', '<small>', 'Heading levels express the document’s heading hierarchy.'],
    ['Why use a label associated with an input?', 'To give the control a clear accessible name', 'To prevent all input validation', 'To make the input read-only', 'Labels identify controls and can enlarge their clickable activation area.'],
    ['Which element should perform a form action?', '<button>', '<div> with no keyboard behavior', '<span> with no role', 'A native button provides activation and keyboard semantics.'],
  ] },
  { id: 'css', name: 'CSS and responsive layouts', match: /\bcss\b|responsive|flexbox/i, entries: [
    ['What does CSS control?', 'The presentation of web content', 'The meaning of every database record', 'The HTTP server’s routing table', 'CSS describes visual presentation, layout, and related styling.'],
    ['What is the standard box-model order from inside to outside?', 'Content, padding, border, margin', 'Margin, content, border, padding', 'Border, margin, padding, content', 'Padding surrounds content; border surrounds padding; margin sits outside the border.'],
    ['What does box-sizing: border-box include in a declared width?', 'Content, padding, and border', 'Only content', 'Content and all external margins', 'Border-box includes padding and border, but not margin, within the declared width.'],
    ['Which layout system is primarily one-dimensional?', 'Flexbox', 'CSS Grid in every use', 'HTML headings', 'Flexbox arranges items along a main axis, while Grid supports explicit rows and columns.'],
    ['What can a media query do?', 'Apply styles when a condition such as viewport width matches', 'Fetch every image from a server', 'Replace all JavaScript functions', 'Media queries adapt styles to viewport and user-preference conditions.'],
    ['Why avoid fixed widths wider than a phone viewport?', 'They can cause horizontal overflow', 'They always improve readability', 'They disable the browser cache', 'Responsive sizing helps layouts fit smaller screens.'],
  ] },
  { id: 'react', name: 'React components', match: /\breact\b/i, entries: [
    ['What is a React component?', 'A reusable unit that describes UI', 'A required database table', 'An entire browser installation', 'Components encapsulate pieces of a user interface.'],
    ['How does a parent normally pass data to a child?', 'Through props', 'By rewriting the child’s source file', 'By changing the browser version', 'Props are inputs passed to a component.'],
    ['What does state represent?', 'Component data that can change over time', 'Only constant CSS rules', 'The file extension of a component', 'State stores changing data that influences the rendered UI.'],
    ['Why use stable keys for list items?', 'To preserve item identity across renders and reordering', 'To encrypt the rendered text', 'To force all items to share state', 'Stable keys help React match each item with its previous instance.'],
    ['How should an array in state normally be updated?', 'Create a new array and set the new state', 'Mutate it silently without a state update', 'Always reload the page', 'Immutable updates give React a new value to render.'],
    ['How should a button receive a click handler?', 'Pass a function to onClick', 'Call the handler immediately while rendering', 'Use a CSS margin rule', 'Passing the function lets React invoke it when the event occurs.'],
  ] },
  { id: 'functions', name: 'Functions', match: /\bfunctions?\b|\bmethods?\b/i, entries: [
    ['What is a function useful for?', 'Packaging reusable behavior', 'Preventing all program errors', 'Replacing every data structure', 'Functions group related work behind a callable interface.'],
    ['What is a parameter?', 'A named input in a function definition', 'Always a global variable', 'The number of files in a project', 'Parameters receive arguments supplied by the caller.'],
    ['What does a return value do?', 'Passes a result back to the caller', 'Always prints text to the screen', 'Restarts the entire application', 'Returning makes a value available to the calling code.'],
    ['How does local scope help?', 'It limits where a variable can be accessed', 'It makes every variable global', 'It prevents functions from taking inputs', 'Local variables belong to their containing scope.'],
    ['What is a side effect?', 'An observable change outside a function’s returned value', 'Any function parameter', 'Only an arithmetic result', 'Examples include changing shared state or writing to a file.'],
    ['Which test is useful for a function accepting a list?', 'An empty list and normal inputs', 'Only the longest variable name', 'Only inputs copied from one successful run', 'Boundary cases reveal behavior that typical inputs may miss.'],
  ] },
  { id: 'loops', name: 'Loops and conditions', match: /\bloops?\b|condition|making decisions|control flow/i, entries: [
    ['What does a loop do?', 'Repeats a block of work', 'Always stops after one statement', 'Automatically sorts all values', 'Loops repeat work based on a range or condition.'],
    ['What determines whether an if branch runs?', 'Whether its condition is true', 'The length of the file name', 'Whether a loop appeared earlier', 'Conditional branches execute based on a Boolean condition.'],
    ['What is an off-by-one error?', 'Running one iteration too many or too few', 'Using two different variable names', 'Printing a number with decimals', 'Incorrect boundary checks often produce off-by-one errors.'],
    ['What does break normally do in a loop?', 'Exits the current loop', 'Skips only the next expression in every function', 'Restarts the program', 'Break ends the nearest enclosing loop in common programming languages.'],
    ['What does continue normally do?', 'Skips the rest of the current iteration', 'Exits the entire program', 'Runs the loop body twice', 'Continue advances control to the next loop iteration.'],
    ['How can an unintended infinite loop be prevented?', 'Ensure its stopping condition can eventually be reached', 'Never update any loop variable', 'Always make the condition true', 'The loop’s state changes must allow termination.'],
  ] },
  { id: 'programming', name: 'Programming fundamentals', match: /programming|\bjava\b|\bpython\b|\bjavascript\b|\bc\+\+|variables|data types|memory management|\bdsa\b|data structures|algorithms/i, entries: [
    ['What is an algorithm?', 'A finite sequence of steps for solving a problem', 'A programming language only', 'A computer’s physical memory', 'Algorithms describe how to solve problems independently of a particular language.'],
    ['What is a variable used for?', 'Referring to a value in a program', 'Guaranteeing that a program has no bugs', 'Replacing every function', 'Variables give names to values or storage locations, depending on the language.'],
    ['Why choose an appropriate data structure?', 'It affects how efficiently data can be stored and accessed', 'It removes the need for all testing', 'It makes every operation constant time', 'Data structures have different costs and capabilities for different operations.'],
    ['How does a syntax error differ from a logic error?', 'Syntax violates language rules; logic produces unintended behavior', 'They always mean the same thing', 'Logic errors always prevent parsing', 'A syntactically valid program can still compute the wrong result.'],
    ['What is an edge case?', 'An input near a boundary or unusual condition', 'Only the most common input', 'A comment at the end of a file', 'Empty inputs, minimum values, and boundary sizes often expose overlooked behavior.'],
    ['What is a useful first step before implementing a solution?', 'Clarify inputs, outputs, and constraints', 'Choose random variable names', 'Ignore examples and start optimizing', 'Understanding the problem guides both implementation and testing.'],
  ] },
  { id: 'web', name: 'Web fundamentals', match: /\bweb\b|\bfrontend\b/i, entries: [
    ['What is the browser’s role?', 'Requesting and displaying web content', 'Only storing database backups', 'Replacing the internet connection', 'A browser fetches resources and renders interactive pages.'],
    ['What does a web server do?', 'Responds to requests for resources or services', 'Always runs inside the user’s display', 'Only draws icons', 'Servers process requests and send responses to clients.'],
    ['Which combination describes common web responsibilities?', 'HTML for structure, CSS for styling, JavaScript for behavior', 'CSS for databases, HTML for passwords, JavaScript for cables', 'All three are only image formats', 'These technologies have complementary roles in web interfaces.'],
    ['What does a URL identify?', 'A resource location', 'Only a computer’s screen size', 'A programming variable’s type', 'URLs specify where and how to access resources.'],
    ['Why should navigation work with a keyboard?', 'So users can operate it without a mouse', 'So the page cannot be cached', 'So all text becomes an image', 'Keyboard access supports many input methods and accessibility needs.'],
    ['What is responsive design?', 'Adapting layouts to available screen space', 'Always using the same fixed desktop width', 'Refreshing the page every second', 'Responsive interfaces remain usable across viewport sizes.'],
  ] },
]

export function quizForTitle(title: string): LessonQuizData {
  const topic = topics.find(candidate => candidate.match.test(title))
  if (topic) return {
    id: `topic-v1-${topic.id}`, topic: topic.name, kind: 'choice',
    questions: topic.entries.map(([prompt, answer, wrong1, wrong2, explanation], index) => {
      const options = [answer, wrong1, wrong2]
      const offset = index % options.length
      return { prompt, options: [...options.slice(offset), ...options.slice(0, offset)], correct: (options.length - offset) % options.length, explanation }
    }),
  }
  return { id: 'recall-v1', topic: title, kind: 'recall', questions: [
    { prompt: 'What is the main idea of this lesson? Explain it in your own words.', explanation: 'Compare your definition with the lesson. Include the main idea and why it matters.' },
    { prompt: 'Which three key facts or steps do you remember without replaying the video?', explanation: 'Replay the relevant section and check each fact or step for accuracy and order.' },
    { prompt: 'Give an original example that demonstrates the topic.', explanation: 'Check that your example actually uses the concept, and explain its expected result.' },
    { prompt: 'How would you apply this topic to a practical problem?', explanation: 'Name the problem, the steps you would take, and how you would check the result.' },
    { prompt: 'What mistake or misconception should someone learning this topic avoid?', explanation: 'Explain why the mistake is wrong and how to correct it using the lesson.' },
    { prompt: 'What limitation, exception, or unanswered question would you investigate next?', explanation: 'Identify what you still need to verify. Revisit the video or your notes to resolve it.' },
  ] }
}

export function answersForQuiz(quiz: LessonQuizData, attempt?: QuizAttempt | null): (number | string | null)[] {
  if (attempt?.quiz_id !== quiz.id || !Array.isArray(attempt.answers) || attempt.answers.length !== quiz.questions.length) return quiz.questions.map(() => null)
  return attempt.answers.map((answer, index) => quiz.kind === 'choice'
    ? typeof answer === 'number' && Number.isInteger(answer) && answer >= 0 && answer < quiz.questions[index].options!.length ? answer : null
    : typeof answer === 'string' ? answer.slice(0, 2000) : null)
}

export function quizForVideo(video: Video): LessonQuizData | null {
  if (video.generated_quiz) return video.generated_quiz
  // Keep previously saved attempts usable; all new quizzes come from OpenAI.
  const legacy = quizForTitle(video.title)
  return video.quiz_attempt?.quiz_id === legacy.id ? legacy : null
}

export function quizComplete(quiz: LessonQuizData, answers: (number | string | null)[]): boolean {
  return answers.length === quiz.questions.length && quiz.questions.every((question, index) => quiz.kind === 'choice'
    ? typeof answers[index] === 'number' && Number.isInteger(answers[index]) && Number(answers[index]) >= 0 && Number(answers[index]) < question.options!.length
    : typeof answers[index] === 'string' && String(answers[index]).trim().length > 0)
}

export function quizScore(quiz: LessonQuizData, answers: (number | string | null)[]): number | null {
  if (quiz.kind === 'recall') return null
  return quiz.questions.reduce((score, question, index) => score + (answers[index] === question.correct ? 1 : 0), 0)
}
