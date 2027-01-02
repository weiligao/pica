import { ExternalLink } from "@/app/components/ExternalLink";
import { REPO } from "@/lib/repo";

/** `operator`: whoever hosts Pica decides whether to be named here. */
export function LegalZh({ operator }: { operator: string | undefined }) {
  return (
    <>
      <section>
        <h2>私人使用</h2>
        <p>
          {operator ? `这个 Pica 由 ${operator} 为自己的家庭私人运营，` : "这个 Pica 由个人为自己的家庭私人运营，"}
          不向其他人提供。运营者在技术上可以看到其中的所有数据。
        </p>
      </section>

      <section>
        <h2>不提供理财建议</h2>
        <p>Pica 汇总你的文件中的信息，可能会出错。一切以原件为准。Pica 不提供投资、税务或法律建议。</p>
      </section>

      <section>
        <h2>源代码和许可</h2>
        <p>
          源代码：<ExternalLink href={REPO}>github.com/weiligao/pica</ExternalLink>，采用{" "}
          <ExternalLink href={`${REPO}/blob/main/LICENSE`}>MIT 许可证</ExternalLink>，不提供任何担保。
        </p>
      </section>

      <section>
        <h2>联系方式</h2>
        <p>
          关于你的数据的问题，请联系运营者。程序错误请在{" "}
          <ExternalLink href={`${REPO}/issues`}>GitHub issue tracker</ExternalLink>{" "}
          报告。那里是公开的：请不要写金额、姓名或账号，也不要附上文件。
        </p>
      </section>
    </>
  );
}
