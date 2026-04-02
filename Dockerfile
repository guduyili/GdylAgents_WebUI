FROM node:20-alpine

WORKDIR /app

ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_ASSISTANT_ID
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_ASSISTANT_ID=$NEXT_PUBLIC_ASSISTANT_ID

RUN yarn config set registry https://registry.npmmirror.com/

COPY package.json yarn.lock ./
RUN yarn install --no-frozen-lockfile

COPY . .

RUN find . -type f -name "*.tsx" -exec sed -i -E "s/import.*from.*next\/font\/google.*/const Inter = (opts?: any) => ({ className: '' });/g" {} +

RUN yarn build

EXPOSE 3000

CMD ["yarn", "start", "-p", "3000"]