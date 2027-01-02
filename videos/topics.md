# Topics

Each day's video takes the line with that day's date (Nepal time); see `DAILY.md`, step 2. Each line gives the folder name, the title, and the mistake that gets made and corrected. To change a day, edit or swap its line. Topics under "Later" wait for next month's plan.

## Done

- [x] `rnn`: Recurrent neural networks
- [x] `overfitting`: Overfitting
- [x] `vector-embeddings`: Vector embeddings
- [x] `cnn-kernel`: CNN kernels
- [x] `svm-kernel`: The SVM kernel trick
- [x] `redis-cache`: Caching with Redis

## December 2026

- [x] Thu 10 Dec: `gradient-descent`: Gradient descent. Wrong: the model tries random numbers until one works. Right: it measures which way the error goes down and takes small steps that way; too big a step overshoots.
- [x] Fri 11 Dec: `tokenization`: Tokens in language models. Wrong: the model reads letters, or whole words. Right: text is cut into tokens, pieces of words with numbers; that is why it miscounts letters.
- [x] Sat 12 Dec: `dns`: How DNS works. Wrong: the browser knows every website's address. Right: it asks a chain of servers (resolver, root, .com, the site's own) and caches the answer.
- [x] Sun 13 Dec: `hallucination`: Why language models make things up. Wrong: the model looks facts up in a database. Right: it predicts likely next tokens, so a fluent wrong answer can score high; RAG grounds it.
- [x] Mon 14 Dec: `database-index`: Database indexes. Wrong: an index makes everything faster, so index every column. Right: it is a sorted lookup like a book's index; reads get fast, writes get slower and it takes space.
- [x] Tue 15 Dec: `attention`: Attention in transformers. Wrong: the model reads one word at a time and forgets the start. Right: every word looks at every other word and weighs which ones matter for it.
- [x] Wed 16 Dec: `load-balancer`: Load balancers. Wrong: buy one huge server for all the traffic. Right: many servers behind a balancer that spreads requests and skips the dead ones.
- [x] Thu 17 Dec: `llm-temperature`: Temperature in language models. Wrong: high temperature makes the model smarter. Right: it flattens the odds of the next token, so the output gets more random, not more correct.
- [x] Fri 18 Dec: `docker`: Docker containers. Wrong: a container is a full virtual machine. Right: it shares the host's kernel and packs only the app and its libraries, so it starts in seconds.
- [x] Sat 19 Dec: `backpropagation`: Backpropagation. Wrong: the network is told the right weights. Right: the error is passed backwards layer by layer, and each weight is nudged by how much it caused.
- [x] Sun 20 Dec: `jwt`: JWT login tokens. Wrong: the token is encrypted, so put the password in it. Right: it is only signed, and anyone can read it; the signature proves nobody changed it.
- [ ] Mon 21 Dec: `big-o`: Big-O notation. Wrong: it is the time a program takes in seconds. Right: it is how the work grows as the input grows; O(n²) blows up where O(log n) barely moves.
- [x] Tue 22 Dec: `dropout`: Dropout. Wrong: switching neurons off at random breaks the network. Right: it stops neurons leaning on each other, so the model generalises; all are back on at test time.
- [x] Wed 23 Dec: `hash-table`: Hash tables. Wrong: finding a name means checking the list one by one. Right: a hash function turns the key into a slot number, so lookup is instant; collisions share a slot.
- [x] Thu 24 Dec: `fine-tuning`: Fine-tuning versus prompting. Wrong: to teach the model your shop's facts, retrain it. Right: facts go in the prompt or through retrieval; fine-tuning changes style and habits.
- [x] Fri 25 Dec: `cdn`: CDNs. Wrong: every user downloads from the one server in America. Right: copies sit on servers near users, so pages load from close by.
- [x] Sat 26 Dec: `k-means`: K-means clustering. Wrong: someone labels every point first. Right: pick k centres, give each point to the nearest, move centres to the middle, repeat until nothing moves.
- [x] Sun 27 Dec: `rate-limiting`: Rate limiting. Wrong: block anyone who sends lots of requests, forever. Right: a token bucket lets each client so many requests a second and refills.
- [x] Mon 28 Dec: `softmax`: Softmax. Wrong: the biggest score just wins and the rest are thrown away. Right: softmax turns all the scores into probabilities that add up to one.
- [x] Tue 29 Dec: `message-queue`: Message queues. Wrong: the shop should send the email before answering the customer. Right: put the job on a queue and let a worker do it later; nothing is lost if it crashes.
- [x] Wed 30 Dec: `precision-recall`: Precision and recall. Wrong: 99% accuracy means the model is great. Right: with rare cases a model that always says no is 99% accurate; precision and recall show it.
- [x] Thu 31 Dec: `oauth`: OAuth login. Wrong: "Log in with Google" gives the app your Google password. Right: Google hands the app a limited token, and you can take it back.

## January 2027

- [x] Fri 1 Jan: `decision-tree`: Decision trees. Wrong: a tree has to ask every question. Right: it asks the question that splits the data best first, and a deep tree overfits.
- [x] Sat 2 Jan: `threads-processes`: Threads and processes. Wrong: more threads always make it faster. Right: threads share memory and can trip over each other; processes are separate.

## Later

- [ ] `websockets`: WebSockets. Wrong: a chat app asks the server for new messages every second. Right: one connection stays open and the server pushes messages the moment they come.
- [ ] `activation-function`: Activation functions. Wrong: stacking more layers is enough. Right: without a non-linearity like ReLU, a hundred layers are the same as one.
- [ ] `git-merge`: Git branches and merges. Wrong: a branch is a copy of the whole folder. Right: it is a pointer to a commit; merging joins two histories, and conflicts are where both changed the same lines.
- [ ] `cross-validation`: Cross-validation. Wrong: test the model on the data it trained on. Right: split the data into folds, train on some and test on the one left out, in turn.
- [ ] `diffusion`: Diffusion image models. Wrong: the model searches the internet for the picture. Right: it starts from pure noise and removes a little noise at a time, guided by the text.
- [ ] `garbage-collection`: Garbage collection. Wrong: memory frees itself the moment you stop using a variable. Right: the collector finds objects nothing points to any more and frees them later.
